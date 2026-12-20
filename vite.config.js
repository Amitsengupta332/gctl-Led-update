import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { navItems } from "./src/data/nav-data.js";

import {
  resolve,
  relative,
} from "node:path";

import {
  existsSync,
  readdirSync,
  readFileSync,
} from "node:fs";

/* =========================================================
   HELPER
   একটি folder-এর ভেতরের সব HTML file recursively collect করবে
========================================================= */

function addHtmlFiles(directory, rootDir, inputs) {
  if (!existsSync(directory)) return;

  const entries = readdirSync(directory, {
    withFileTypes: true,
  });

  entries.forEach((entry) => {
    const fullPath = resolve(
      directory,
      entry.name,
    );

    // Nested folder হলে আবার scan করবে
    if (entry.isDirectory()) {
      addHtmlFiles(
        fullPath,
        rootDir,
        inputs,
      );

      return;
    }

    // শুধু HTML file
    if (
      !entry.isFile() ||
      !entry.name.endsWith(".html")
    ) {
      return;
    }

    const inputName = relative(
      rootDir,
      fullPath,
    )
      .replace(/\\/g, "/")
      .replace(/\.html$/, "");

    inputs[inputName] = fullPath;
  });
}


/* =========================================================
   BUILD HTML INPUTS
========================================================= */

function getHtmlInputs() {
  const rootDir = process.cwd();

  const inputs = {};

  /* ---------------------------------------------------------
     1. ROOT HTML FILES
     index.html
     about.html
     contact.html
     projects.html
     etc.
  --------------------------------------------------------- */

  const rootFiles = readdirSync(rootDir, {
    withFileTypes: true,
  });

  rootFiles.forEach((entry) => {
    if (
      !entry.isFile() ||
      !entry.name.endsWith(".html")
    ) {
      return;
    }

    const inputName =
      entry.name.replace(
        /\.html$/,
        "",
      );

    inputs[inputName] = resolve(
      rootDir,
      entry.name,
    );
  });


  /* ---------------------------------------------------------
     2. NESTED HTML FOLDERS

     products/
     professional-services/
  --------------------------------------------------------- */

  const htmlFolders = [
    "products",
    "professional-services",
  ];

  htmlFolders.forEach((folderName) => {
    addHtmlFiles(
      resolve(rootDir, folderName),
      rootDir,
      inputs,
    );
  });


  return inputs;
}


/* =========================================================
   CLEAN / DYNAMIC ROUTES
========================================================= */

function cleanRoutes() {
  function routeMiddleware(
    req,
    res,
    next,
  ) {
    if (!req.url) {
      next();
      return;
    }

    const pathname =
      req.url.split("?")[0];


    /* -------------------------------------------------------
       BLOG DETAILS
    ------------------------------------------------------- */

    if (
      pathname.startsWith("/blogs/")
    ) {
      req.url =
        "/blog-details.html";
    }


    /* -------------------------------------------------------
       VIDEO DETAILS
    ------------------------------------------------------- */

    else if (
      pathname.startsWith("/videos/")
    ) {
      req.url =
        "/video-details.html";
    }


    /* -------------------------------------------------------
       PROJECT DETAILS
    ------------------------------------------------------- */

    else if (
      pathname.startsWith(
        "/project-details/",
      )
    ) {
      req.url =
        "/project-details.html";
    }


    /* -------------------------------------------------------
       PRODUCT DETAILS
    ------------------------------------------------------- */

    else if (
      pathname.startsWith(
        "/products/details/",
      )
    ) {
      req.url =
        "/index.html";
    }


    next();
  }


  return {
    name: "clean-routes",

    configureServer(server) {
      server.middlewares.use(
        routeMiddleware,
      );
    },

    configurePreviewServer(server) {
      server.middlewares.use(
        routeMiddleware,
      );
    },
  };
}


function copyDigitalSignageFragments() {
  return {
    name: "copy-digital-signage-fragments",
    apply: "build",
    buildStart() {
      const root = process.cwd();
      const digitalSignage = navItems.find((item) => item.label === "Digital Signage");
      const products = digitalSignage.categories
        .flatMap((category) => category.children)
        .flatMap((category) => category.groups)
        .flatMap((group) => group.products);
      const fragments = new Set();

      for (const { link } of products) {
        if (!link?.startsWith("/products/")) continue;
        const pagePath = resolve(root, link.slice(1));
        this.addWatchFile(pagePath);
        const html = readFileSync(pagePath, "utf8").replace(/<!--[\s\S]*?-->/g, "");
        const componentPaths = html.matchAll(
          /data-component=["']\/(product-pages\/[^"']+\.html)["']/g,
        );
        for (const [, fragment] of componentPaths) {
          if (!existsSync(resolve(root, "public", fragment))) fragments.add(fragment);
        }
      }

      // These fragments are fetched at runtime and live outside Vite's public directory.
      for (const fileName of fragments) {
        const sourcePath = resolve(root, fileName);
        this.addWatchFile(sourcePath);
        this.emitFile({ type: "asset", fileName, source: readFileSync(sourcePath) });
      }
    },
  };
}

/* =========================================================
   HOMEPAGE LCP: inline existing navbar + hero templates at
   build/dev time. No extra fetch or JS required to show them.
   Source-of-truth stays in public/components/*.html.
========================================================= */
function inlineHomepageCriticalHtml() {
  const rootDir = process.cwd();
  const replacements = [
    {
      file: "navbar.html",
      placeholder: /<div\s+data-component="\/components\/navbar\.html"\s+data-critical="true"\s+class="[^"]*"\s*>\s*<\/div>/,
    },
    {
      file: "hero.html",
      placeholder: /<div\s+data-component="\/components\/hero\.html"\s+data-critical="true"\s+class="[^"]*"\s*>\s*<\/div>/,
    },
  ];

  return {
    name: "inline-homepage-critical-html",
    // Dev CSS is injected by main.js. Keep the placeholders until
    // those styles load, otherwise raw navbar SVGs flash on first paint.
    // Production Vite builds emit CSS links, so retain the LCP optimization.
    apply: "build",
    enforce: "pre",
    transformIndexHtml(html, context) {
      const route = (context?.path || "").split("?")[0];
      if (route !== "/index.html" && route !== "/") return html;

      let output = html;
      for (const { file, placeholder } of replacements) {
        const htmlFragment = readFileSync(
          resolve(rootDir, "public", "components", file),
          "utf8",
        );
        if (placeholder.test(output)) {
          output = output.replace(placeholder, htmlFragment);
        }
      }
      return output;
    },
  };
}

/* =========================================================
   VITE CONFIG
========================================================= */

export default defineConfig({
  appType: "mpa",

  // যদি domain root-এ deploy করো
  base: "/",

  plugins: [
    tailwindcss(),
    inlineHomepageCriticalHtml(),
    copyDigitalSignageFragments(),
    cleanRoutes(),
  ],


  /* =======================================================
     BUILD
  ======================================================= */

  build: {
    outDir: "dist",

    emptyOutDir: true,

    rollupOptions: {
      input: getHtmlInputs(),
    },
  },
});
