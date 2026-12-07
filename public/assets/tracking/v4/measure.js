(function () {
  "use strict";
  var current = document.currentScript;
  if (!current) return;
  var route = current.dataset.route;
  var label = current.dataset.label;
  var labelled = typeof label === "string" && route === undefined;
  var ga = current.dataset.ga;
  var clarityId = current.dataset.clarity;
  // In a frame the first-party choice cookies may be withheld, so a decline could not be seen.
  var byDefault = current.dataset.default === "on" && window.top === window.self;
  var armed = false;
  var started = false;

  // Outside the consent regions the server marks the tag: a tool is on unless declined.
  function on(name) {
    var c = document.cookie.split("; ");
    return c.indexOf(name + "=granted") !== -1 || (byDefault && c.indexOf(name + "=denied") === -1);
  }

  function add(src) {
    var el = document.createElement("script");
    el.async = true;
    el.src = src;
    document.head.appendChild(el);
  }

  // After both frames, so a decline in another tab is visible. One start.
  function beginGa() {
    if (!labelled && window.location.pathname !== route) return;
    if (ga && on("__Host-sa_analytics")) {
      // Google's tag sends its own page_view with the real address; on an error page that address becomes the label.
      if (labelled) window.history.replaceState(window.history.state, "", label);
      window.dataLayer = window.dataLayer || [];
      function gtag() { window.dataLayer.push(arguments); }
      gtag("js", new Date());
      gtag("config", ga, {
        page_location: window.location.origin + (labelled ? label : route), page_title: labelled ? label : route, page_referrer: "",
        cookie_domain: "none", cookie_expires: 15552000,
        allow_google_signals: true, allow_ad_personalization_signals: false,
      });
      add("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(ga));
    }
  }

  function beginClarity() {
    if (labelled || window.location.pathname !== route || /[?#]/.test(document.referrer)) return;
    var loc = window.location;
    var hash = loc.hash;
    if (!clarityId || !on("__Host-sa_recordings") || loc.href.split("#", 1)[0].indexOf("?") !== -1) return;
    if (hash !== "" && document.getElementById(decodeURIComponent(hash.slice(1))) === null) return;
    document.documentElement.setAttribute("data-clarity-mask", "true");
    window.clarity = window.clarity || function () {
      (window.clarity.q = window.clarity.q || []).push(arguments);
    };
    window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
    add("https://www.clarity.ms/tag/" + encodeURIComponent(clarityId));
    window.addEventListener("pageshow", withdraw);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") withdraw();
    });
  }

  // No Clarity stop API. GA4 is not listening: its view is already sent.
  function withdraw() {
    try {
      if (on("__Host-sa_recordings")) return;
      // Otherwise Clarity writes its cookies again as the page unloads.
      window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "denied" });
      var names = ["_clck", "_clsk"];
      for (var i = 0; i < names.length; i++) {
        document.cookie = names[i] + "=; Max-Age=0; Path=/";
        document.cookie = names[i] + "=; Max-Age=0; Path=/; Domain=" + window.location.hostname;
      }
      window.location.reload();
    } catch (e) {}
  }

  function paint() {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        if (started) return;
        started = true;
        try { beginGa(); } catch (e) {}
        try { beginClarity(); } catch (e) {}
      });
    });
  }

  function arm() {
    if (armed) return;
    armed = true;
    if (document.prerendering) document.addEventListener("prerenderingchange", paint);
    else paint();
  }

  if (document.readyState === "complete") arm();
  else window.addEventListener("load", arm);
})();
