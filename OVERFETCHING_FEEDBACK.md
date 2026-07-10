# Overfetching Review & Feedback

A review of how the customer frontend fetches data from the Django API, focused on **overfetching** — requesting more data, more rows, more nested objects, or more often than the UI actually needs.

Scope reviewed: `src/services/api.ts`, `src/services/apiClient.ts`, `src/state/apiStore.tsx`, `src/hooks/useApi.ts`, and the main pages (`HomePage`, `EventsPage`, `EventDetailsPage`, `VenueDetailPage`, `SocialHubsPage`, `SearchResults`).

---

## TL;DR

The app uses a **"fetch everything, filter on the client"** model. On startup and on every Home visit it downloads **all events and all social hubs across all pages**, stores them in a global reducer, and then every page filters that in-memory array. This is the single biggest source of overfetching and it gets linearly worse as the dataset grows.

Top issues by impact:

1. `getAllEvents` / `getAllSocialHubs` loop through **every page** of the API (Sev: High)
2. HomePage **force-refreshes the entire dataset on every visit**, bypassing cache (Sev: High)
3. **Double initial load** — store loads all data, then HomePage immediately reloads it (Sev: High)
4. **Client-side filtering/search** despite the API supporting query params (Sev: Medium-High)
5. **Effect dependencies** re-trigger full fetches (`state.events`, `state.socialHubs`) (Sev: Medium)
6. **Heavy nested payloads** (every event embeds full venue + owner) (Sev: Medium)
7. Mutations re-fetch the **whole** dataset instead of one record (Sev: Medium)

---

## Detailed findings

### 1. `fetchAllPages` downloads the entire table (High)

`src/services/api.ts`

```509:545:src/services/api.ts
const fetchAllPages = async <T>(listFunction: (params?: Record<string, any>) => Promise<ApiResponse<T>>, params?: Record<string, any>): Promise<T[]> => {
  const allResults: T[] = []
  let nextUrl: string | undefined = undefined
  let page = 1

  do {
    try {
      const response = await listFunction({ ...params, page })
      allResults.push(...response.results)
      nextUrl = response.next
      page++
    } catch (error) {
      console.error('Error fetching page:', error)
      break
    }
  } while (nextUrl)

  return allResults
}
```

`getAllEvents` and `getAllSocialHubs` are built on this. With `DEFAULT_PAGE_SIZE: 20`, 600 events = **30 sequential round-trips**, all loaded into memory. These are also done **serially** (each page waits for the previous), so latency scales with row count too.

**Impact:** bandwidth, memory, and time-to-interactive all grow linearly with the database. The Home page only displays ~8 venues and a few event cards, but pulls the whole catalog.

**Recommendation:**
- Stop fetching all pages for list views. Request only what's shown (e.g. `page_size` of the visible count) and add real pagination / infinite scroll.
- For Home, request small targeted slices: e.g. `events?ordering=start_time&page_size=10`, `social-hubs?ordering=-average_rating&page_size=8`.

---

### 2. HomePage force-refreshes the whole dataset on every visit (High)

`src/pages/HomePage.tsx`

```27:65:src/pages/HomePage.tsx
  useEffect(() => {
    if (location.pathname !== '/') return

    const refreshData = async (forceRefresh: boolean = true) => {
      ...
        const events = await apiUtils.getAllEvents(undefined, forceRefresh)
        ...
        const socialHubs = await apiUtils.getAllSocialHubs(undefined, forceRefresh)
      ...
    }

    refreshData(true)
  }, [location.pathname, dispatch])
```

`forceRefresh = true` sets `{ enabled: false }`, which **bypasses the cache entirely**. So every time the user lands on `/` (including back-navigation), the app re-pulls *all pages* of events and social hubs — even though a 1-minute cache exists specifically for this.

**Impact:** the caching layer is effectively defeated for the most-visited screen. Repeated full-catalog downloads on normal navigation.

**Recommendation:** rely on the cache (`forceRefresh = false`) and use TTL for freshness, or add a lightweight "pull to refresh" gesture for explicit refresh instead of forcing it on every mount.

---

### 3. Double initial load (High)

The store provider loads everything on startup:

```459:520:src/state/apiStore.tsx
          const events = await apiUtils.getAllEvents()
          dispatch({ type: 'set_events', events: events })
          ...
        const socialHubs = await apiUtils.getAllSocialHubs()
          ...
        const eventCategories = await apiUtils.getAllEventCategories()
```

Then HomePage mounts and immediately force-refreshes events + social hubs again (finding #2). On a cold start the user pays for **two full catalog loads** back-to-back (the second one bypassing cache).

**Recommendation:** pick one owner of initial load. If the store loads it, HomePage shouldn't re-pull; if HomePage owns it, the store shouldn't. De-duplicate.

---

### 4. Client-side filtering/search instead of server-side (Medium-High)

The API clearly supports server-side filters — they're defined but mostly used for "fetch then ignore params" flows. Meanwhile the UI filters the full in-memory list:

- `EventsPage` filters by category/search/sort entirely in memory over `useUnfilteredEvents()`:

```73:109:src/pages/EventsPage.tsx
  const allEvents = useUnfilteredEvents()
  const filteredEvents = allEvents.filter(event => {
    ...
    if (categoryId && event.category.id !== categoryId) return false
    if (searchQuery) { ... }
    ...
  })
```

- `SearchResults` searches over `state.events`, `state.socialHubs`, `state.eventCategories` client-side:

```35:65:src/components/SearchResults.tsx
    const filteredEvents = (state.events || []).filter(event => { ... })
    const filteredVenues = (state.socialHubs || []).filter(venue => { ... })
    const filteredCategories = (state.eventCategories || []).filter(category => { ... })
```

`apiUtils` already has `getEventsByCategory`, `searchEvents`, `filterEventsByPrice`, etc. that pass query params — but the screens don't use them; they download all and filter.

**Impact:** to show one category (maybe 10 events) the app downloads the entire events table.

**Recommendation:** push filters/search/sort to the server (`?category=`, `?search=`, `?ordering=`, `?price__lte=`) and render the paginated response. This is also more correct (search would otherwise only match already-loaded rows).

---

### 5. Effect dependencies that re-trigger full fetches (Medium)

**EventDetailsPage** re-fetches the single event whenever the global events array changes:

```428:454:src/pages/EventDetailsPage.tsx
  useEffect(() => {
    const fetchEventData = async () => {
      if (!id) return
      ...
        const data = await apiClient.get(`events/${id}/`) as EventData
        setEventData(data)
      ...
    }
    fetchEventData()
  }, [id, state.events])
```

`state.events` in the dependency array means any background update to the events list causes another `events/{id}/` request. The dep should be `[id]`. Also, the event may already exist in `state.events`, so a network call may be avoidable entirely (use store first, fetch only the extra detail fields).

**VenueDetailPage** re-runs the batch fetch when `state.socialHubs` changes, and it also overwrites the **global** events list with just this venue's events:

```42:75:src/pages/VenueDetailPage.tsx
  useEffect(() => {
    const fetchVenueData = async () => {
      if (!id) return
      ...
        const batchResponse = await apiService.socialHubs.getWithRelated(id)
        ...
        dispatch({ type: 'set_events', events: batchResponse.events })
        dispatch({ type: 'set_comments', comments: batchResponse.comments })
        dispatch({ type: 'set_ratings', ratings: batchResponse.ratings })
      ...
    }
    fetchVenueData()
  }, [id, dispatch, state.socialHubs])
```

`dispatch({ type: 'set_events', events: batchResponse.events })` replaces the shared catalog with one venue's subset — which then makes Home/Events look "empty" and triggers the next screen to re-fetch everything. The `state.socialHubs` dependency can also cause repeat batch calls.

**Recommendation:** narrow dependencies to `[id]`; don't overwrite the global `events` with a venue-scoped subset (keep venue events in local component state, which the page already partially does via `venueEvents`).

---

### 6. Heavy nested payloads / no field selection (Medium)

The serializers return deeply nested objects per row:

```109:147:src/services/api.ts
export interface Event {
  ...
  category: EventCategory
  social_hub: SocialHub   // full venue...
  ...
}

export interface Reservation {
  ...
  customer: Customer      // full customer...
  event: Event            // ...which embeds full venue + owner
}
```

`SocialHub` embeds a full `Owner` (with email, mobile, national_code, balance, etc.). So a list of events drags along venue + owner details for every card, most of which the card never shows. A reservations list multiplies this (customer + event + venue + owner per item).

**Impact:** large JSON payloads, especially combined with "fetch all pages". Also leaks owner PII (email, mobile, national code, balance) to the customer app.

**Recommendation:** add list-specific serializers / sparse fieldsets so list endpoints return only what cards render (id, name, image, price, start_time, venue name/id). Fetch full detail only on the detail screen.

---

### 7. Mutations re-fetch the entire dataset (Medium)

After a rating/comment, the app reloads everything rather than the affected record:

```132:132:src/components/RatingReview.tsx
        const updatedSocialHubs = await apiUtils.getAllSocialHubs()
```

```118:119:src/components/CommentForm.tsx
          const batchResponse = await apiService.socialHubs.getWithRelated(socialHubId)
          dispatch({ type: 'set_events', events: batchResponse.events })
```

The tag-based cache invalidation in `apiClient` already exists; a mutation could invalidate just the relevant tag and refetch the single venue, not all social hubs.

**Recommendation:** after a mutation, refetch only the affected entity (or update it in place from the mutation response) and lean on tag invalidation.

---

### 8. Smaller notes

- **Auth restore** does `auth/profile/` → `customers/{id}/` → `reservations?customer_id=` sequentially on startup (`src/state/apiStore.tsx` ~371-400). Reasonable, but it's additive on top of the double catalog load. Consider parallelizing and deferring reservations until needed.
- **`verifyPhoneAndLogin` / `completeProfile`** make a second raw `fetch` to `customers/{id}/` right after auth (`src/hooks/useApi.ts`), bypassing the cached client. If the auth response can include the customer object, that round-trip disappears.
- **`getCacheKey`** ignores the auth token, so a cached list from one user can be served to another after switching accounts (correctness, not strictly overfetching).

---

## Suggested priority order

| # | Change | Effort | Payoff |
|---|--------|--------|--------|
| 1 | Stop force-refresh on HomePage (use cache/TTL) | XS | High |
| 2 | De-duplicate store vs HomePage initial load | S | High |
| 3 | Fix `EventDetailsPage` dep `[id]`; don't overwrite global events in `VenueDetailPage` | S | Medium-High |
| 4 | Replace `fetchAllPages` for lists with paginated/limited requests | M | High |
| 5 | Move category/search/sort filtering to server query params | M | High |
| 6 | Add list-only serializers (drop nested owner/venue from cards) | M (needs backend) | Medium-High |
| 7 | Refetch single entity after mutations instead of all | S | Medium |

Items 1–3 are quick wins with no backend changes and remove the most egregious repeated full-catalog downloads. Items 4–6 are the structural fix that makes the app scale with the dataset.
