# CartoDisplace
https://carto-displace.vercel.app/

An advanced feature displacement engine for cartographic generalization. This tool automatically resolves spatial conflicts between map features (like roads, rivers, and highways) to ensure legible and aesthetically pleasing map rendering.

![CartoDisplace Dashboard](https://via.placeholder.com/1200x600?text=CartoDisplace+Pro+Dashboard)

## 🌟 Key Features

*   **Intelligent Conflict Detection**: Automatically identifies overlapping features based on their width and priority.
*   **Physics-Based Displacement**: Uses a recursive force-directed algorithm to gently nudge features apart while preserving their original shape as much as possible.
*   **Priority Handling**:
    *   **Highways (P1)**: Highest priority, least likely to move.
    *   **Roads (P2)**: Medium priority.
    *   **Rivers (P3)**: Lowest priority, most flexible (optional).
*   **Real-Time Visualization**:
    *   **X-Ray Mode**: View original vs. displaced positions simultaneously.
    *   **Vector Overlay**: Visualize the displacement vectors for every node.
    *   **Conflict Heatmap**: Highlights active collision zones in red.
*   **WKT Support**: Native support for Well-Known Text (WKT) format for interoperability with GIS tools (QGIS, ArcGIS, PostGIS).
*   **Export Capability**: Download the resolved geometry as a WKT file.

## 🛠️ Tech Stack

*   **Frontend Framework**: [React 19](https://react.dev/)
*   **Build Tool**: [Vite](https://vitejs.dev/)
*   **Styling**: [Tailwind CSS v4](https://tailwindcss.com/)
*   **Language**: [TypeScript](https://www.typescriptlang.org/)
*   **Deployment**: [Vercel](https://vercel.com/)

## 🚀 Getting Started

### Prerequisites

*   [Node.js](https://nodejs.org/) (v18 or higher recommended)
*   npm (comes with Node.js)

### Installation

1.  **Clone the repository** (if applicable) or download the source code.
2.  **Install dependencies**:

    ```bash
    npm install
    ```

### Running Locally

To start the development server:

```bash
npm run dev
```

The application will be available at `http://localhost:3000`.

### Building for Production

To create an optimized production build:

```bash
npm run build
```

The output will be in the `dist` directory.

## 📖 Usage Guide

1.  **Load Data**:
    *   The app loads with a default sample dataset.
    *   Click **LOAD WKT** to upload your own `.wkt` or `.txt` file containing `LINESTRING` or `MULTILINESTRING` features.
2.  **Configure Engine**:
    *   **Min Clearance**: Adjust the minimum required distance between features (default: 6px).
    *   **Max Iterations**: Set the maximum number of displacement passes (default: 8).
    *   **Rivers Mutable**: Toggle whether rivers can be moved (useful for preserving hydrography).
3.  **Run Displacement**:
    *   Click **RESOLVE** to start the engine.
    *   Watch the **Live Violations** counter drop as the engine resolves conflicts.
4.  **Analyze Results**:
    *   Use the view toggles (**X-RAY**, **ORIGINAL**, **RESULT**) to inspect changes.
    *   Enable **Show Vectors** to see exactly how far each node moved.
5.  **Export**:
    *   Click **EXPORT** to download the displaced geometry as a WKT file.

## ☁️ Deployment

### Vercel (Recommended)

This project is optimized for deployment on Vercel.

1.  Push your code to a Git repository (GitHub, GitLab, Bitbucket).
2.  Import the project into Vercel.
3.  Vercel will detect `Vite` and automatically configure the build settings:
    *   **Build Command**: `npm run build`
    *   **Output Directory**: `dist`
4.  Click **Deploy**.

*Note: A `vercel.json` file is included to handle client-side routing.*

## 📂 Project Structure

```
/
├── src/
│   ├── App.tsx           # Main application component & UI
│   ├── geoService.ts     # Core geometry displacement engine & WKT parser
│   ├── types.ts          # TypeScript interfaces
│   ├── index.css         # Tailwind CSS imports & global styles
│   └── main.tsx          # Entry point
├── public/               # Static assets
├── index.html            # HTML template
├── package.json          # Dependencies & scripts
├── tsconfig.json         # TypeScript configuration
├── vite.config.ts        # Vite configuration (with Tailwind plugin)
└── vercel.json           # Vercel deployment configuration
```

## 📄 License

This project is open-source and available under the MIT License.
