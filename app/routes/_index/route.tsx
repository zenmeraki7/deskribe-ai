// app/routes/app.tsx

import type {
  LoaderFunctionArgs,
  HeadersFunction,
} from "@remix-run/node";
import {
  Outlet,
  useLoaderData,
  useRouteError,
  Link,
} from "@remix-run/react";

import {
  AppProvider as PolarisProvider,
  Frame,
  TopBar,
  Navigation,
} from "@shopify/polaris";

import polarisStyles from "@shopify/polaris/build/esm/styles.css?url";
import { AppProvider as ShopifyAppBridgeProvider } from "@shopify/shopify-app-remix/react";
import { NavMenu } from "@shopify/app-bridge-react";

import { authenticate } from "../../shopify.server";
import { boundary } from "@shopify/shopify-app-remix/server";

// ----------------------
// LINKS
// ----------------------
export const links = () => [
  { rel: "stylesheet", href: polarisStyles },
];

// ----------------------
// LOADER
// ----------------------
export async function loader({ request }: LoaderFunctionArgs) {
  await authenticate.admin(request);

  return {
    apiKey: process.env.SHOPIFY_API_KEY ?? "",
    host: new URL(request.url).searchParams.get("host") ?? "",
  };
}

// ----------------------
// COMPONENT
// ----------------------
export default function App() {
  const { apiKey, host } = useLoaderData<typeof loader>();

  return (
    <ShopifyAppBridgeProvider
      isEmbeddedApp
      apiKey={apiKey}
      host={host}
    >
      <PolarisProvider>
        <Frame
          navigation={
            <Navigation location="/">
              <Navigation.Section
                title="Based Descriptions"
                items={[
                  {
                    label: "Home",
                    url: "/app",
                  },
                  {
                    label: "History",
                    url: "/app/history",
                  },
                ]}
              />
            </Navigation>
          }
          topBar={<TopBar showNavigationToggle />}
        >
          {/* Shopify App Bridge Mobile Nav Menu */}
          <NavMenu>
            <Link to="/app" rel="home">
              Home
            </Link>
            <Link to="/app/history">History</Link>
          </NavMenu>

          {/* Main Content */}
          <Outlet />
        </Frame>
      </PolarisProvider>
    </ShopifyAppBridgeProvider>
  );
}

// ----------------------
// ERROR BOUNDARY
// ----------------------
export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

// ----------------------
// HEADERS
// ----------------------
export const headers: HeadersFunction = (headersArgs) =>
  boundary.headers(headersArgs);
