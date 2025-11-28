import React from "react";
import "../styles/history.css";

const history = [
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

export default function AdditionalPage() {
  return (
    <>
     <div className="history-container">
      <h2>Generation History</h2>

      <table className="history-table">
        <thead>
          <tr>
            <th>Product Title</th>
            <th>Generated Description</th>
            <th>Date & Time</th>
          </tr>
        </thead>

        <tbody>
          {history.length === 0 ? (
            <tr>
              <td  className="empty">No history found</td>
            </tr>
          ) : (
            history.map((item, index) => (
              <tr key={index}>
                <td>{item.title}</td>
                <td>{item.description}</td>
                <td>{new Date(item.createdAt).toLocaleString()}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
    </>
  );
}

// function Code({ children }: { children: React.ReactNode }) {
//   return (
    
//   );
// }
