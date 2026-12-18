import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import App from '../src/App';

export function render(url: string): string {
  return renderToString(
    createElement(MemoryRouter, { initialEntries: [url] }, createElement(App)),
  );
}
