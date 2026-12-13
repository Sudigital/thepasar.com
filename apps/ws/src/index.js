const NETWORK = "solana";
const MAX_TOKENS = 6;
const UPSTREAM = "wss://stream.coingecko.com/v1";
const CHANNEL = "OnchainSimpleTokenPrice";
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function identifier() {
  return JSON.stringify({ channel: CHANNEL });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/ws") {
      return new Response("Not found", { status: 404 });
    }
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const token = url.searchParams.get("token") ?? "";
    if (!token) {
      return new Response("Unauthorized", { status: 401 });
    }
    const mints = [...new Set((url.searchParams.get("mints") ?? "").split(","))]
      .map((mint) => mint.trim())
      .filter((mint) => BASE58.test(mint))
      .slice(0, MAX_TOKENS);
    if (mints.length === 0) {
      return new Response("No tokens", { status: 400 });
    }
    if (!env.COINGECKO_API_KEY) {
      return new Response("Stream not configured", { status: 503 });
    }

    let authorized = false;
    try {
      const me = await env.API.fetch("https://api/v1/me", {
        headers: { authorization: `Bearer ${token}` },
      });
      authorized = me.ok;
    } catch (error) {
      authorized = false;
    }
    if (!authorized) {
      return new Response("Unauthorized", { status: 401 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const upstream = new WebSocket(
      `${UPSTREAM}?x_cg_pro_api_key=${encodeURIComponent(env.COINGECKO_API_KEY)}`,
    );
    let subscribed = false;

    const setTokens = () => {
      if (!subscribed) return;
      upstream.send(
        JSON.stringify({
          command: "message",
          identifier: identifier(),
          data: JSON.stringify({
            "network_id:token_addresses": mints.map(
              (mint) => `${NETWORK}:${mint}`,
            ),
            action: "set_tokens",
          }),
        }),
      );
    };

    upstream.addEventListener("message", (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message.type === "welcome") {
        upstream.send(
          JSON.stringify({ command: "subscribe", identifier: identifier() }),
        );
      } else if (message.type === "confirm_subscription") {
        subscribed = true;
        setTokens();
      } else if (message.c === "G1") {
        try {
          server.send(JSON.stringify(message));
        } catch {
          // client gone
        }
      }
    });
    upstream.addEventListener("close", () => {
      try {
        server.close(1000, "upstream closed");
      } catch {
        // already closed
      }
    });
    upstream.addEventListener("error", () => {
      try {
        server.close(1011, "upstream error");
      } catch {
        // already closed
      }
    });
    server.addEventListener("message", () => {
      // client messages are ignored; the mints are fixed per connection
    });
    server.addEventListener("close", () => {
      try {
        upstream.close();
      } catch {
        // already closed
      }
    });

    return new Response(null, { status: 101, webSocket: client });
  },
};
