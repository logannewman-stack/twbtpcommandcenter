import type { MetadataRoute } from "next";

// Lets a woman add The Owners' Lounge to her phone's home screen, where it opens like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "The Owners’ Lounge",
    short_name: "The Lounge",
    description: "The private home of The Woman Behind the Practice, 2027.",
    start_url: "/lounge",
    scope: "/lounge/",
    display: "standalone",
    background_color: "#F5EFE4",
    theme_color: "#F5EFE4",
    icons: [
      { src: "/lounge/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/lounge/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/lounge/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
