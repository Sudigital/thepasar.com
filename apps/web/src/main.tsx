import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";

import { PrivyProvider } from "@privy-io/react-auth";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import "./index.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element #root is missing");
}

const appId = import.meta.env.VITE_PRIVY_APP_ID;

if (!appId) {
  throw new Error("VITE_PRIVY_APP_ID is missing");
}

createRoot(root).render(
  <StrictMode>
    <PrivyProvider
      appId={appId}
      config={{
        appearance: {
          theme: "dark",
          accentColor: "#f2b544",
        },
        loginMethods: ["email", "wallet"],
      }}
    >
      <App />
    </PrivyProvider>
  </StrictMode>,
);
