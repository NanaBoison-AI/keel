import { lazy, Suspense } from "react";
import { createHashRouter, Outlet, RouterProvider } from "react-router";
import { ToastProvider } from "../components/Toast";
import { Layout } from "./Layout";
import { Today } from "./Today";
import { Journey } from "./Journey";
import { Deck } from "./Deck";
import { Library } from "./Library";
import { Notebook } from "./Notebook";
import { Settings } from "./Settings";
import { WatchScreen } from "./Watch";
import { useAppearance, useSettings } from "../lib/hooks";

/** Dev-only gallery of every Watch scene with worst-case text (left out of production builds). */
const WatchGallery = import.meta.env.DEV
  ? lazy(() => import("./dev/WatchGallery").then((m) => ({ default: m.WatchGallery })))
  : null;

/** Full-screen routes (the Watch player): no header or tab bar, same theme. */
function Bare() {
  useAppearance(useSettings());
  return <Outlet />;
}

export const routes = [
  {
    element: <Layout />,
    children: [
      { path: "/", element: <Today /> },
      { path: "/journey", element: <Journey /> },
      { path: "/deck/:packId", element: <Deck /> },
      { path: "/library", element: <Library /> },
      { path: "/notebook", element: <Notebook /> },
      { path: "/settings", element: <Settings /> },
    ],
  },
  {
    element: <Bare />,
    children: [
      { path: "/watch/:packId", element: <WatchScreen /> },
      ...(WatchGallery
        ? [
            {
              path: "/dev/watch-gallery",
              element: (
                <Suspense fallback={null}>
                  <WatchGallery />
                </Suspense>
              ),
            },
          ]
        : []),
    ],
  },
];

const router = createHashRouter(routes);

export function App() {
  return (
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>
  );
}
