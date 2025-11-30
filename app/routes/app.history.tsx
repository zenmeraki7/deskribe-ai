// app/routes/app.history.tsx

import {
  defer,
  type LoaderFunctionArgs
} from "@remix-run/node";
import { useLoaderData, Await } from "@remix-run/react";
import {
  Page,
  Card,
  Text,
  BlockStack,
  InlineStack,
  Spinner,
  Frame,
} from "@shopify/polaris";
import { Suspense } from "react";
import { authenticate } from "../shopify.server";
import { getHistory } from "../services/history.server";

// ---------------------
// LOADER (Streaming)
// ---------------------
export async function loader({ request }: LoaderFunctionArgs) {
  await authenticate.admin(request);

  const historyPromise = getHistory();

  return defer({
    history: historyPromise,
  });
}

// ---------------------
// COMPONENT
// ---------------------
export default function HistoryPage() {
  const data = useLoaderData<typeof loader>();

  return (
    <Frame>
      <Page title="Generation History">
        <Card>
          <Suspense fallback={<Spinner />}>
            <Await resolve={data.history}>
              {(history) => (
                <BlockStack gap="400">
                  {history.length === 0 ? (
                    <Text as="p">No history found.</Text>
                  ) : (
                    history.map((item: any, i: number) => (
                      <Card key={i} roundedAbove="sm">
                        <BlockStack gap="300">
                          <Text as="p" variant="headingMd">{item.title}</Text>

                          <Text as="p">{item.description}</Text>

                          <InlineStack align="space-between">
                            <Text as="p" tone="subdued" variant="bodySm">
                              {new Date(item.createdAt).toLocaleString()}
                            </Text>
                          </InlineStack>
                        </BlockStack>
                      </Card>
                    ))
                  )}
                </BlockStack>
              )}
            </Await>
          </Suspense>
        </Card>
      </Page>
    </Frame>
  );
}
