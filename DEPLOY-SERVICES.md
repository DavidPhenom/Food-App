# Deploying the two outside services

FoodVerse works without these, but two features are only as good as the services behind them. Neither can be bundled in the app: they are separate servers you run or rent.

## 1. Road routing (courier ETA)
Without it the courier estimate is a straight-line distance with a road factor, and it is labelled "estimate".
- Run any OSRM-compatible service (OSRM itself, or a hosted one that speaks the same `/route/v1/driving/lng,lat;lng,lat` API). Load Nigeria road data (OpenStreetMap extract).
- Set the server environment variable `ROUTING_URL=https://your-osrm.example.com`.
- The server asks it for road distance and time (2.5 s timeout). If it fails or is slow, the app falls back to the labelled estimate. Nothing breaks.
- Check: `GET /route?from=lat,lng&to=lat,lng` on the server should return `source: "road"`.

## 2. TURN relay (voice calls on mobile data)
Calls use WebRTC with a public STUN server by default. That connects most phones on Wi-Fi, but many mobile networks (carrier NAT) need a TURN relay, or the call connects with no sound or not at all.
- Run `coturn` on a public server with a static IP, with a long-term credential.
- Set `ICE_SERVERS` to a JSON list, for example:
  `ICE_SERVERS='[{"urls":"stun:turn.example.com:3478"},{"urls":"turn:turn.example.com:3478","username":"USER","credential":"PASS"}]'`
- The app fetches this from `/calls/config` when a call starts. Use short-lived credentials if you can.
- Test with two real phones on two different mobile networks before launch. This has not been tested here.

## Not covered by code
The stored-value (wallet) licence and its limits, tax, bank reconciliation and SMS delivery are legal or provider matters. Set the wallet limits in the admin console only after you know what your licence allows.

## Checking your setup
Admin console, Fees and settings, "Outside services", "Check now" (live server only). It tells you whether `ROUTING_URL` answers with a road route and whether a TURN port is reachable. It cannot test a real call; do that with two phones.
