/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-9f2d5e12'], (function (workbox) { 'use strict';

  workbox.setCacheNameDetails({
    prefix: "regional-spi"
  });
  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "402b66900e731ca748771b6fc5e7a068"
  }, {
    "url": "pwa-512x512.png",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "pwa-192x192.png",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "index.html",
    "revision": "8d449f1bddb415e2bcdaf46f4adeac58"
  }, {
    "url": "icon.png",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "favicon.ico",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "assets/main.css",
    "revision": null
  }, {
    "url": "assets/app.js",
    "revision": null
  }, {
    "url": "assets/aistudio/image_f38364a1.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_ee090e06.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_eb569697.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_e9b532af.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_e87f1dc5.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_d894642e.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_d61b3df8.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_ca84df18.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_c5476a44.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_c1b7f4ee.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_c0d24aff.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_bbb024f9.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_b9aa89d0.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_b38a01ba.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_af1191f7.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_a2e9cf5a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_a0c4fb5d.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_9faccb86.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_95fe6e0a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_931af7fc.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_92aeebce.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_90a5f857.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_809c74ff.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_7c796d3a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_7b05708e.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_71cad32b.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_7193d054.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_63cb6dfb.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_5f6e91b4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_5f2164d5.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_4fd70b5c.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_4bd69020.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_4bb41bf2.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_44cb814c.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_4388dc00.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_43680fd0.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_3f3de0a4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_3e282bc3.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_3cc5c302.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_3b735d65.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_327336aa.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_31f86e51.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_2d46735d.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_2bdf8fb8.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_28786bb1.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_219d67db.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_1c721800.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_15bd925c.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_0c66b19d.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_08491dba.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_04457cb6.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Captura_de_tela_2026-10-30_230120_e9a407f4.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "favicon.ico",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "pwa-192x192.png",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "pwa-512x512.png",
    "revision": "1f3ad5bd1d203bc9dc3e54b662ea15d7"
  }, {
    "url": "manifest.webmanifest",
    "revision": "3f44a431d88bd78f7ad363b8d41ee1c2"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/hdxgkrqpuuxfqlhxbziy\.supabase\.co\/.*/i, new workbox.NetworkOnly(), 'GET');

}));
