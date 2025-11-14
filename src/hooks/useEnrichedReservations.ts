import { useState, useEffect } from 'react'
import { useUserReservations } from '../state/apiStore'
import { apiClient } from '../services/apiClient'

export function useEnrichedReservations() {
  const userReservations = useUserReservations()
  const [enrichedReservations, setEnrichedReservations] = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const enrichReservations = async () => {
      if (userReservations.length === 0) {
        setEnrichedReservations([])
        return
      }

      setLoading(true)
      try {
        const enriched = await Promise.all(
          userReservations.map(async (reservation) => {
            // If event is already a full object, return as is
            if (typeof reservation.event === 'object' && reservation.event.id) {
              return reservation
            }

            // If event is just an ID string, fetch the full event data
            if (typeof reservation.event === 'string') {
              try {
                const eventData = await apiClient.get(`events/${reservation.event}/`)
                return {
                  ...reservation,
                  event: eventData
                }
              } catch (error) {
                // Check if it's a 404 error (event not found)
                if (error instanceof Error && error.message.includes('404')) {
                  console.warn(`Event ${reservation.event} not found (404) - creating fallback event data`)
                  console.log('Available reservation data:', {
                    event_name: reservation.event_name,
                    venue_name: reservation.venue_name,
                    event_time: reservation.event_time,
                    total_amount: reservation.total_amount,
                    number_of_people: reservation.number_of_people
                  })
                  // Create a fallback event object with real information from reservation
                  const fallbackEvent = {
                    id: reservation.event,
                    name: reservation.event_name || 'Event Not Available',
                    description: 'Event details are no longer available',
                    image_url: null,
                    price: reservation.total_amount ? reservation.total_amount / (reservation.number_of_people || 1) : 0,
                    category: { name: 'Unknown' },
                    social_hub: { name: reservation.venue_name || 'Unknown Venue' },
                    event_status: 'cancelled',
                    start_time: reservation.event_time || reservation.reservation_date || new Date().toISOString(),
                    end_time: reservation.event_time || reservation.reservation_date || new Date().toISOString(),
                    capacity: 0,
                    minimum: 0,
                    total_reserved_people: reservation.number_of_people || 0,
                    ticket_closing_timer: null,
                    requirements: [],
                    isFallback: true // Flag to identify fallback events
                  }
                  return {
                    ...reservation,
                    event: fallbackEvent
                  }
                } else {
                  console.error(`Error fetching event ${reservation.event}:`, error)
                  // For other errors, return the reservation as is
                  return reservation
                }
              }
            }

            // If event is undefined or null, return as is
            return reservation
          })
        )

        // All reservations are now valid (no null values)
        setEnrichedReservations(enriched)
      } catch (error) {
        console.error('Error enriching reservations:', error)
        setEnrichedReservations(userReservations)
      } finally {
        setLoading(false)
      }
    }

    enrichReservations()
  }, [userReservations])

  return { enrichedReservations, loading }
}
