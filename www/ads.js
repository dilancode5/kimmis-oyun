// Google AdSense: reklamlar yalnızca web sitesinde yüklenir.
// iOS ve Android uygulamalarında (KIMMIS_APP) ve başka adreslerde hiç yüklenmez.
(function () {
  "use strict";
  if (window.KIMMIS_APP) return;
  var h = location.hostname;
  if (!/(^|\.)birileriuretiyor\.com$/.test(h) && h !== "localhost") return;
  var s = document.createElement("script");
  s.async = true;
  s.crossOrigin = "anonymous";
  s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5069042873948978";
  document.head.appendChild(s);
})();
