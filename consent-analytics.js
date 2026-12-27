/* Aitziber Running Coach — GA4 opt-in (modo básico).
   No carga Google Analytics hasta que el visitante acepta. */
(function () {
  "use strict";

  var MEASUREMENT_ID = "G-DVXBKCE6C4";
  var STORAGE_KEY = "arc_analytics_consent_v1";
  var CONSENT_LIFETIME = 180 * 24 * 60 * 60 * 1000;
  var analyticsLoaded = false;

  function savedChoice() {
    try {
      var stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (stored && (stored.choice === "accepted" || stored.choice === "rejected") &&
          Number.isFinite(stored.time) && stored.time <= Date.now() &&
          Date.now() - stored.time < CONSENT_LIFETIME) return stored.choice;
    } catch (e) { /* Puede desactivarse el almacenamiento local. */ }
    return null;
  }

  var choice = savedChoice();

  function saveChoice(value) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice: value, time: Date.now() }));
    } catch (e) { /* La elección funciona en esta página sin persistencia. */ }
  }

  function pageLocationForAnalytics() {
    // Conservamos etiquetas de campaña válidas, pero no los parámetros de
    // contacto (servicio/origen) ni otros datos que puedan identificar a nadie.
    var clean = new URL(location.origin + location.pathname);
    var params = new URLSearchParams(location.search);
    ["utm_source", "utm_medium", "utm_campaign"].forEach(function (name) {
      var value = params.get(name);
      if (value && /^[a-z0-9_-]{1,60}$/i.test(value)) clean.searchParams.set(name, value);
    });
    return clean.href;
  }

  function enableAnalytics() {
    if (choice !== "accepted" || analyticsLoaded) return;
    analyticsLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };

    // Por defecto, denegado. En modo básico no se carga ninguna etiqueta
    // hasta el consentimiento; entonces se actualiza exclusivamente analítica.
    window.gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied"
    });
    window.gtag("consent", "update", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied"
    });
    window.gtag("js", new Date());
    window.gtag("config", MEASUREMENT_ID, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: 15552000,
      cookie_update: false,
      page_location: pageLocationForAnalytics(),
      page_title: document.title
    });
    var tag = document.createElement("script");
    tag.async = true;
    tag.src = "https://www.googletagmanager.com/gtag/js?id=" + MEASUREMENT_ID;
    document.head.appendChild(tag);
  }

  function deleteAnalyticsCookies() {
    var names = document.cookie.split(";").map(function (cookie) {
      return cookie.trim().split("=")[0];
    }).filter(function (name) { return /^_ga($|_)/.test(name); });
    var rootDomain = location.hostname.replace(/^www\./, "");
    names.forEach(function (name) {
      var erase = name + "=; Max-Age=0; Path=/; SameSite=Lax";
      document.cookie = erase;
      document.cookie = erase + "; Domain=" + rootDomain;
      document.cookie = erase + "; Domain=." + rootDomain;
    });
  }

  // Solo categorías predefinidas; jamás se envían nombre, teléfono, email,
  // texto del mensaje ni parámetros de URL arbitrarios a Analytics.
  window.ARCAnalytics = {
    trackLead: function (details) {
      if (choice !== "accepted" || !analyticsLoaded || typeof window.gtag !== "function") return;
      var services = ["entreno", "nutri", "integrado", "puntual", "nose"];
      var origins = ["pagina-entrenamiento", "pagina-nutricion"];
      var service = details && services.includes(details.service) ? details.service : "sin_especificar";
      var origin = details && origins.includes(details.origin) ? details.origin : "portada";
      window.gtag("event", "generate_lead", {
        lead_source: "formulario_web",
        service_type: service,
        source_page: origin
      });
    }
  };

  function init() {
    var ui = document.createElement("div");
    ui.id = "arc-cookies";
    ui.innerHTML = [
      '<section class="arc-cookie-panel" role="region" aria-label="Preferencias de cookies">',
        '<div class="arc-cookie-heading">Tu privacidad importa</div>',
        '<p>Usamos Google Analytics para conocer las visitas y las consultas enviadas desde la web. ',
        'Solo activaremos sus cookies si las aceptas. Puedes rechazarlas sin perder ninguna funcionalidad. ',
        '<a href="politica-cookies.html">Política de cookies</a>.</p>',
        '<div class="arc-cookie-details" hidden>',
          '<p><strong>Necesarias:</strong> permiten guardar tu elección (siempre activas).</p>',
          '<label><input id="arc-analytics-check" type="checkbox"> ',
          '<span><strong>Analíticas (opcionales):</strong> Google Analytics 4. ',
          'Miden visitas, páginas consultadas y formularios completados, sin enviar los datos del formulario.</span></label>',
          '<button type="button" class="arc-cookie-save">Guardar mi elección</button>',
        '</div>',
        '<div class="arc-cookie-actions">',
          '<button type="button" class="arc-cookie-choice arc-cookie-reject">Rechazar</button>',
          '<button type="button" class="arc-cookie-choice arc-cookie-accept">Aceptar</button>',
          '<button type="button" class="arc-cookie-config">Configurar</button>',
        '</div>',
      '</section>',
      '<button type="button" class="arc-cookie-manage" hidden aria-label="Cambiar preferencias de cookies">Cookies</button>'
    ].join("");
    document.body.appendChild(ui);
    var banner = ui.querySelector(".arc-cookie-panel");
    var manage = ui.querySelector(".arc-cookie-manage");
    var details = ui.querySelector(".arc-cookie-details");
    var check = ui.querySelector("#arc-analytics-check");

    function showChoices(openDetails) {
      banner.hidden = false;
      manage.hidden = true;
      details.hidden = !openDetails;
      check.checked = choice === "accepted";
      if (openDetails) check.focus();
    }

    function choose(next) {
      var wasAccepted = choice === "accepted";
      choice = next;
      saveChoice(next);
      banner.hidden = true;
      manage.hidden = false;
      if (next === "accepted") enableAnalytics();
      else if (wasAccepted) {
        if (typeof window.gtag === "function") {
          window.gtag("consent", "update", {
            analytics_storage: "denied",
            ad_storage: "denied",
            ad_user_data: "denied",
            ad_personalization: "denied"
          });
        }
        window["ga-disable-" + MEASUREMENT_ID] = true;
        deleteAnalyticsCookies();
        // La recarga elimina las etiquetas cargadas en esta sesión.
        location.reload();
      }
    }

    ui.querySelector(".arc-cookie-accept").addEventListener("click", function () { choose("accepted"); });
    ui.querySelector(".arc-cookie-reject").addEventListener("click", function () { choose("rejected"); });
    ui.querySelector(".arc-cookie-config").addEventListener("click", function () { showChoices(true); });
    ui.querySelector(".arc-cookie-save").addEventListener("click", function () {
      choose(check.checked ? "accepted" : "rejected");
    });
    manage.addEventListener("click", function () { showChoices(true); });

    if (choice) {
      banner.hidden = true;
      manage.hidden = false;
      enableAnalytics();
    } else {
      showChoices(false);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
