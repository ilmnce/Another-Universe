import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Another Universe",
    short_name: "Another Universe",
    description: "Just admit it, you're lonely, don't you?",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
      {
        src: "/laura-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/laura-icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
