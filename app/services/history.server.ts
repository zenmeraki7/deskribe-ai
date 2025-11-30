// app/services/history.server.ts

// Replace with MongoDB or Prisma later.
// This mock simulates DB access (async).
export async function getHistory() {
  // TODO: Replace with real DB query
  return [
    {
      title: "Nike Air Max",
      description: "A breathable lightweight shoe perfect for running...",
      createdAt: "2025-11-28T12:45:00Z",
    },
    {
      title: "Adidas Hoodie",
      description: "Soft cotton hoodie ideal for winter...",
      createdAt: "2025-11-28T10:22:00Z",
    },
  ];
}
