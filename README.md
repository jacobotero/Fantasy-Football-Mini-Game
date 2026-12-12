# Fantasy Football Draft Battle

A real-time fantasy football draft game where 2-3 players compete in a snake draft to build the best team using actual 2025 NFL season stats.

**Play it:** [fantasy-football-mini-game.vercel.app](https://fantasy-football-mini-game.vercel.app)

## Features

- 🏈 2-player or 3-player modes
- 📊 Real 2025 NFL season data from Sleeper API
- 🔄 Snake draft order (alternating picks)
- 📅 Week-by-week player selection (weeks 1-18)
- 🎯 Standard fantasy scoring (PPR)
- ⚠️ Custom penalty system (-10 points)
- 🔒 Score hiding/revealing feature

## Tech Stack

**Frontend:**

- React 19.2.0
- Vite 7.2.4
- React Router
- Socket.io Client

**Backend:**

- Node.js / Express
- Socket.io 4.6.1
- Sleeper API integration

1. Clone the repository### Setup- Node.js (v16 or higher)### Prerequisites## Local Development

```bash
git clone <your-repo-url>
cd Fantasy-Trivia
```

2. Install dependencies for both client and server

```bash
# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

```

3. Start the backend server
```

```bash
cd server
node server.js
```

Server runs on `http://localhost:3001````

4. Start the frontend (in a new terminal)

```bash
cd client
npm run dev
```

Client runs on `http://localhost:5173`

## Deployment

### Backend (Render/Railway)

1. Connect your GitHub repo to Render
2. Create a new Web Service
3. Root directory: `server`
4. Build command: `npm install`
5. Start command: `node server.js`
6. Add environment variable: `PORT=3001`

### Frontend (Vercel)

1. Connect your GitHub repo to Vercel
2. Root directory: `client`
3. Build command: `npm run build`
4. Output directory: `dist`
5. Add environment variable: `VITE_SOCKET_URL=<your-render-backend-url>`

## How to Play

1. **Create Game**: Choose 2-player or 3-player mode
2. **Snake Draft**: Take turns selecting players (draft order alternates each round)
3. **Build Team**: 1 QB, 2 WR, 2 RB, 1 TE
4. **Choose Weeks**: Select the week (1-18) for each player's performance
5. **Apply Penalties**: Use -10 point buttons for rule violations
6. **Reveal Scores**: Toggle score visibility to see who won!

## License

MIT
