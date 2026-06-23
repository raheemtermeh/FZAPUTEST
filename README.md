# FunZone Customer Frontend

React TypeScript application for customers to discover and book events at social hubs.

## 🚀 Features

- **Phone-based Authentication**: SMS verification for secure login
- **Event Discovery**: Browse upcoming events by category, venue, or location
- **Favorites**: Save favorite venues for quick access
- **Reservations**: Book tickets for events with real-time availability
- **Shopping Cart**: Add multiple events to cart before checkout
- **Ratings & Comments**: Rate and review events and venues
- **Profile Management**: Complete user profile with Persian support
- **Multi-language Support**: Persian (Farsi) language support
- **Solar Hijri Calendar**: Support for Persian calendar dates
- **Interactive Maps**: Location-based venue discovery

## 🏗️ Project Structure

```
funzone-frontend-customer/
├── src/
│   ├── components/          # React components
│   ├── pages/              # Page components
│   ├── services/           # API services
│   ├── hooks/              # Custom React hooks
│   ├── contexts/           # React contexts
│   ├── utils/              # Utility functions
│   ├── i18n/               # Internationalization
│   └── styles/             # Stylesheets
├── public/                 # Static assets
├── package.json
├── vite.config.ts
└── Dockerfile
```

## 📋 Prerequisites

- **Node.js**: 18.x or higher
- **npm** or **yarn**: Latest version
- **Docker** & **Docker Compose**: (optional, for containerized setup)

## 🚀 Quick Start

### Local Development Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Set up environment variables** (optional for local development):
   Create a `.env` file if you need to override defaults:
   ```env
   VITE_API_BASE_URL=https://api.beta.zoneco.org/api
   VITE_FRONTEND_URL=https://beta.zoneco.org
   VITE_DEV_PORT=5174
   ```
   
   **Note**: The default API URL is `https://api.beta.zoneco.org/api` for production use.

3. **Start development server**:
   ```bash
   npm run dev
   ```

The app will be available at `http://localhost:5174`

### Docker Setup

```bash
# Build and run
docker build -t funzone-frontend-customer .
docker run -p 80:80 funzone-frontend-customer

# Or use with docker-compose (see funzone-infrastructure repository)
```

## 🔧 Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_BASE_URL` | Backend API URL | `https://api.beta.zoneco.org/api` |
| `VITE_FRONTEND_URL` | Frontend URL | `https://beta.zoneco.org` |
| `VITE_DEV_PORT` | Development port | `5174` |

## 📚 Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build

## 🛠️ Tech Stack

- **Framework**: React 18.3.1
- **Language**: TypeScript
- **Build Tool**: Vite 5.4.2
- **Styling**: Tailwind CSS 3.4.10
- **Routing**: React Router DOM 6.26.2
- **Calendar**: react-multi-date-picker with Persian calendar support
- **Maps**: Leaflet with react-leaflet

## 🎨 Key Features Implementation

### Authentication
- Phone number-based login with SMS verification
- JWT token management
- Protected routes

### Event Discovery
- Category-based filtering
- Location-based search
- Date filtering with Persian calendar
- Favorite venues

### Booking Flow
- Shopping cart functionality
- Reservation management
- Real-time availability

## 🧪 Testing

```bash
npm test
```

## 🚀 Deployment

1. **Build production bundle**:
   ```bash
   npm run build
   ```

2. **Deploy `dist/` folder** to your web server (Nginx, Apache, etc.)

3. **Configure environment variables** in your hosting platform

## 📦 Dependencies

See `package.json` for all dependencies.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📄 License

[Your License]

## 🔗 Related Repositories

- [funzone-backend](../funzone-backend) - Django REST API
- [funzone-frontend-owner](../funzone-frontend-owner) - Owner React App
- [funzone-infrastructure](../funzone-infrastructure) - Docker Compose setup

