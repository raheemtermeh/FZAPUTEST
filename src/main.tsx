import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import "./styles.css";
import AppLayout from "./ui/AppLayout";
import HomePage from "./pages/HomePage";
import FiltersPage from "./pages/FiltersPage";
import EventDetailsPage from "./pages/EventDetailsPage";
import LoginPage from "./pages/LoginPage";
import ProfilePage from "./pages/ProfilePage";
import CartPage from "./pages/CartPage";
import CategoriesPage from "./pages/CategoriesPage";
import VenuePage from "./pages/VenuePage";
import VenueDetailPage from "./pages/VenueDetailPage";
import SocialHubsPage from "./pages/SocialHubsPage";
import ReservationsPage from "./pages/ReservationsPage";
import MVPDemoPage from "./pages/MVPDemoPage";
import EventsPage from "./pages/EventsPage";
import MapPage from "./pages/MapPage";
import SupportPage from "./pages/SupportPage";
import WalletPage from "./pages/WalletPage";
import PaymentCallbackPage from "./pages/PaymentCallbackPage";
import RootProvider from "./ui/RootProvider";
import { LanguageProvider } from "./contexts/LanguageContext";
import ErrorBoundary from "./components/ErrorBoundary";
import ScrollRestoration from "./components/ScrollRestoration";

// Create a wrapper component that includes all providers
function AppWithProviders() {
  const router = createBrowserRouter(
    [
      {
        path: "/",
        element: (
          <ErrorBoundary>
            <ScrollRestoration />
            <LanguageProvider>
              <RootProvider>
                <AppLayout />
              </RootProvider>
            </LanguageProvider>
          </ErrorBoundary>
        ),
        errorElement: <ErrorBoundary />,
        children: [
          {
            index: true,
            element: <HomePage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "events",
            element: <EventsPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "filters",
            element: <FiltersPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "categories",
            element: <CategoriesPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "venues",
            element: <SocialHubsPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "map",
            element: <MapPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "venue/:id",
            element: <VenueDetailPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "event/:id",
            element: <EventDetailsPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "profile",
            element: <ProfilePage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "reservations",
            element: <ReservationsPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "support",
            element: <SupportPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "wallet",
            element: <WalletPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "cart",
            element: <CartPage />,
            errorElement: <ErrorBoundary />,
          },
          {
            path: "payment/callback",
            element: <PaymentCallbackPage />,
            errorElement: <ErrorBoundary />,
          },
          // Catch-all route for unmatched paths
          { path: "*", element: <HomePage />, errorElement: <ErrorBoundary /> },
        ],
      },
      {
        path: "/login",
        element: (
          <ErrorBoundary>
            <ScrollRestoration />
            <LanguageProvider>
              <RootProvider>
                <LoginPage />
              </RootProvider>
            </LanguageProvider>
          </ErrorBoundary>
        ),
        errorElement: <ErrorBoundary />,
      },
      {
        path: "/demo",
        element: (
          <ErrorBoundary>
            <ScrollRestoration />
            <LanguageProvider>
              <RootProvider>
                <MVPDemoPage />
              </RootProvider>
            </LanguageProvider>
          </ErrorBoundary>
        ),
        errorElement: <ErrorBoundary />,
      },
      // Catch-all route for root level unmatched paths
      {
        path: "*",
        element: (
          <ErrorBoundary>
            <ScrollRestoration />
            <LanguageProvider>
              <RootProvider>
                <HomePage />
              </RootProvider>
            </LanguageProvider>
          </ErrorBoundary>
        ),
        errorElement: <ErrorBoundary />,
      },
    ],
    {
      future: {
        v7_startTransition: true,
      },
    }
  );

  return <RouterProvider router={router} />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppWithProviders />
  </React.StrictMode>
);

// In the native app the web assets are bundled inside the APK and served
// locally, so a cache-first service worker only adds a stale-content layer that
// stops new builds from showing. Inside Capacitor we remove any service worker
// left over from a previous build and wipe its caches so the freshly bundled
// assets are used. On the real web we only register the SW in production:
// CACHE_NAME in sw.js uses {{BUILD_TIME}} which is replaced at Docker build time,
// so in development that placeholder is never replaced and a cache-first SW would
// keep serving a stale bundle. We therefore clean up SW/caches in dev instead.
const runningInCapacitor =
  typeof window !== "undefined" &&
  ((window as any).Capacitor !== undefined ||
    (window as any).capacitor !== undefined ||
    navigator.userAgent.includes("Capacitor"));

const unregisterServiceWorkersAndClearCaches = () => {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      registrations.forEach((registration) => registration.unregister());
    })
    .catch(() => {
      // Ignore: nothing to unregister
    });
  if ("caches" in window) {
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .catch(() => {
        // Ignore: cache clearing is best-effort
      });
  }
};

if ("serviceWorker" in navigator) {
  if (runningInCapacitor || !import.meta.env.PROD) {
    unregisterServiceWorkersAndClearCaches();
  } else {
    // Web (PWA), production only: register the service worker and reload once a
    // new one activates so users get fresh content after a deployment.
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          console.log("ServiceWorker registered:", reg.scope);
          reg.addEventListener("updatefound", () => {
            const newWorker = reg.installing;
            if (newWorker) {
              newWorker.addEventListener("statechange", () => {
                if (
                  newWorker.state === "activated" &&
                  navigator.serviceWorker.controller
                ) {
                  console.log("New SW activated, reloading for fresh content");
                  window.location.reload();
                }
              });
            }
          });
        })
        .catch((err) => console.warn("ServiceWorker registration failed:", err));
    });
  }
}

// Clear image cache on app startup in Capacitor to prevent stale images
if (typeof window !== 'undefined') {
  import('./utils/capacitorImageUtils').then(({ isCapacitor, clearImageCache }) => {
    if (isCapacitor()) {
      // Clear cache after a short delay to ensure app is fully loaded
      setTimeout(() => {
        clearImageCache().catch(err => {
          console.warn('Failed to clear image cache on startup:', err);
        });
      }, 1000);
    }
  }).catch(err => {
    // Silently fail if module can't be loaded
    console.warn('Could not load capacitor image utils:', err);
  });
}