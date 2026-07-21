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
 * navigation history, and pressing back again on the home page exits the app.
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
 * Routes incoming deep links into the in-app router for payment returns.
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

    const navigatePaymentReturn = (rawUrl: string, source: string) => {
      console.log("[FZ-PAY]", "useDeepLinkRouting.received", { source, rawUrl });
      import("./utils/payment")
        .then(({ parsePaymentReturnUrl, closePaymentGateway, payLog }) => {
          const target = parsePaymentReturnUrl(rawUrl);
          if (!target) {
            payLog("useDeepLinkRouting.parse_null_skip", { source, rawUrl });
            return;
          }

          payLog("useDeepLinkRouting.closing_browser_then_navigate", {
            source,
            target,
          });
          closePaymentGateway().finally(() => {
            const route = new URL(target, "https://capacitor.local");
            payLog("useDeepLinkRouting.router.navigate", {
              pathname: route.pathname,
              search: route.search,
              hash: route.hash,
            });
            router.navigate({
              pathname: route.pathname,
              search: route.search,
              hash: route.hash,
            });
          });
        })
        .catch((err) => {
          console.warn("[FZ-PAY] Failed to handle payment deep link:", err);
        });
    };

    Promise.all([import("@capacitor/app"), import("./utils/payment")])
      .then(([{ App }, { payLog }]) => {
        if (cancelled) {
          return;
        }

        payLog("useDeepLinkRouting.registered");

        App.getLaunchUrl()
          .then((launch) => {
            payLog("useDeepLinkRouting.getLaunchUrl", launch ?? null);
            if (launch?.url) {
              navigatePaymentReturn(launch.url, "getLaunchUrl");
            }
          })
          .catch((err) => {
            payLog("useDeepLinkRouting.getLaunchUrl_error", err);
          });

        const handlePromise = App.addListener("appUrlOpen", (event) => {
          navigatePaymentReturn(event.url, "appUrlOpen");
        });

        removeListener = () => {
          handlePromise.then((handle) => handle.remove()).catch(() => {});
        };
      })
      .catch((err) => {
        console.warn("[FZ-PAY] Failed to register deep link handler:", err);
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

// Register service worker with forced update on each deployment (production web only).
// Inside Capacitor the bundled APK assets must not be cached by a service worker.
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
    .catch(() => {});
  if ("caches" in window) {
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .catch(() => {});
  }
};

if ("serviceWorker" in navigator) {
  if (runningInCapacitor || !import.meta.env.PROD) {
    unregisterServiceWorkersAndClearCaches();
  } else {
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
if (typeof window !== "undefined") {
  import("./utils/capacitorImageUtils")
    .then(({ isCapacitor, clearImageCache }) => {
      if (isCapacitor()) {
        setTimeout(() => {
          clearImageCache().catch((err) => {
            console.warn("Failed to clear image cache on startup:", err);
          });
        }, 1000);
      }
    })
    .catch((err) => {
      console.warn("Could not load capacitor image utils:", err);
    });
}
