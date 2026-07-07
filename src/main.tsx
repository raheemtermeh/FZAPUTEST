import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";

type AppRouter = ReturnType<typeof createBrowserRouter>;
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
import PaymentAppReturnPage from "./pages/PaymentAppReturnPage";
import RootProvider from "./ui/RootProvider";
import { LanguageProvider } from "./contexts/LanguageContext";
import ErrorBoundary from "./components/ErrorBoundary";
import ScrollRestoration from "./components/ScrollRestoration";

/**
 * Wires the Android hardware back button to the in-app router so it mirrors
 * standard mobile navigation: pressing back steps one entry back through the
 * navigation history (e.g. a detail page returns to the home page), and pressing
 * back again on the home page exits the app.
 *
 * Capacitor does not navigate the WebView history on its own. Without a
 * `backButton` listener the native activity falls back to Android's default
 * `onBackPressed`, which finishes the activity and exits the whole app from any
 * screen. Registering this listener restores the expected behavior.
 */
function useAndroidBackButton(router: AppRouter) {
  useEffect(() => {
    const isCapacitor =
      typeof window !== "undefined" &&
      ((window as any).Capacitor !== undefined ||
        navigator.userAgent.includes("Capacitor"));

    if (!isCapacitor) {
      return;
    }

    let removeListener: (() => void) | undefined;
    let cancelled = false;

    import("@capacitor/app")
      .then(({ App }) => {
        if (cancelled) {
          return;
        }

        const handlePromise = App.addListener("backButton", () => {
          const pathname = router.state.location.pathname;
          const isHome = pathname === "/" || pathname === "";

          if (isHome) {
            App.exitApp();
            return;
          }

          // React Router tracks its position in `window.history.state.idx`.
          // When there is a previous in-app entry, step back; otherwise fall
          // back to the home page (e.g. when launched directly into a deep link).
          const historyIndex = (window.history.state?.idx as number) ?? 0;
          if (historyIndex > 0) {
            router.navigate(-1);
          } else {
            router.navigate("/");
          }
        });

        removeListener = () => {
          handlePromise.then((handle) => handle.remove()).catch(() => {});
        };
      })
      .catch((err) => {
        console.warn("Failed to register Android back button handler:", err);
      });

    return () => {
      cancelled = true;
      removeListener?.();
    };
  }, [router]);
}

/**
 * Routes incoming deep links into the in-app router. Payment gateways return the
 * user to `https://zoneco.org/payment/app-return?...` (Android bridge),
 * `https://zoneco.org/payment/callback?...` (verified App Link), or
 * `com.zoneco.funzone://payment/callback?...` (custom scheme). Android intent
 * filters bring the app to the foreground and Capacitor emits `appUrlOpen`.
 */
function useDeepLinkRouting(router: AppRouter) {
  useEffect(() => {
    const isCapacitor =
      typeof window !== "undefined" &&
      ((window as any).Capacitor !== undefined ||
        navigator.userAgent.includes("Capacitor"));

    if (!isCapacitor) {
      return;
    }

    let removeListener: (() => void) | undefined;
    let cancelled = false;

    const navigatePaymentReturn = (rawUrl: string) => {
      import("./utils/payment")
        .then(({ parsePaymentReturnUrl, closePaymentGateway }) => {
          const target = parsePaymentReturnUrl(rawUrl);
          if (!target) {
            return;
          }

          closePaymentGateway().finally(() => {
            router.navigate(target);
          });
        })
        .catch((err) => {
          console.warn("Failed to handle payment deep link:", err);
        });
    };

    Promise.all([import("@capacitor/app"), import("./utils/payment")])
      .then(([{ App }]) => {
        if (cancelled) {
          return;
        }

        // Cold start: app launched directly from a payment deep link.
        App.getLaunchUrl()
          .then((launch) => {
            if (launch?.url) {
              navigatePaymentReturn(launch.url);
            }
          })
          .catch(() => {});

        const handlePromise = App.addListener("appUrlOpen", (event) => {
          navigatePaymentReturn(event.url);
        });

        removeListener = () => {
          handlePromise.then((handle) => handle.remove()).catch(() => {});
        };
      })
      .catch((err) => {
        console.warn("Failed to register deep link handler:", err);
      });

    return () => {
      cancelled = true;
      removeListener?.();
    };
  }, [router]);
}

// Create a wrapper component that includes all providers
function AppWithProviders() {
  const [router] = useState<AppRouter>(() =>
    createBrowserRouter(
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
          {
            path: "payment/app-return",
            element: <PaymentAppReturnPage />,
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
    )
  );

  useAndroidBackButton(router);
  useDeepLinkRouting(router);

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