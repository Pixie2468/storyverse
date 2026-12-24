import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  layout("components/app-shell.tsx", [
    index("routes/home.tsx"),
    route("story-creation", "routes/story-creation.tsx"),
    route("script-studio", "routes/script-studio.tsx"),
    route("character-vault", "routes/character-vault.tsx"),
    route("production-studio", "routes/production-studio.tsx"),
    route("distribution", "routes/distribution.tsx"),
    route("projects", "routes/projects.tsx"),
    route("templates", "routes/templates.tsx"),
  ]),
] satisfies RouteConfig;
