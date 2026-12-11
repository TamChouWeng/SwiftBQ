import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import SharedVersionView from './components/SharedVersionView';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Version data link (?v=<versionId>): routed here, before App/AppProvider mount, so the
// share page needs no login and never reads localStorage or refetches the app's data.
// GitHub Pages only serves index.html, hence a query string rather than a path route.
const sharedVersionId = new URLSearchParams(window.location.search).get('v');
const isUuid = !!sharedVersionId && /^[0-9a-f-]{36}$/i.test(sharedVersionId);

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    {isUuid ? <SharedVersionView versionId={sharedVersionId!} /> : <App />}
  </React.StrictMode>
);
