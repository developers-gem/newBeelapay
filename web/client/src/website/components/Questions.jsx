import React from 'react';

export function Questions({ items }) {
  return (
    <div className="questions">
      {items.map(([question, answer]) => (
        <details key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>
      ))}
    </div>
  );
}
