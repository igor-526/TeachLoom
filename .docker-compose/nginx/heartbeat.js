// Присутствие ученика в презентации TeachLoom. nginx подключает скрипт к HTML через sub_filter,
// сами презентации не меняются. Без зависимостей и без URL TeachLoom: пинг идёт в путь проекта,
// иначе браузер не отправит cookie с Path=/<проект>/.
(function () {
  "use strict";

  var PING_INTERVAL_MS = 60000;

  var framed;
  try {
    framed = window.top !== window;
  } catch (error) {
    // Доступ к top из чужого origin бросает исключение — это тоже фрейм.
    framed = true;
  }
  if (framed || window.__tlHeartbeat) {
    return;
  }
  window.__tlHeartbeat = true;

  var project = window.location.pathname.split("/")[1];
  if (!project) {
    return;
  }
  // Сегмент берётся в исходной URL-кодировке, чтобы совпасть с Path cookie.
  var pingUrl = "/" + project + "/_tl/ping";
  var timer = null;
  var stopped = false;

  function stopTimer() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState === "visible") {
      ping();
      stopTimer();
      timer = setInterval(ping, PING_INTERVAL_MS);
    } else {
      stopTimer();
    }
  }

  function stop() {
    stopped = true;
    stopTimer();
    document.removeEventListener("visibilitychange", onVisibilityChange);
  }

  function ping() {
    if (stopped) {
      return;
    }
    try {
      fetch(pingUrl, { method: "POST", credentials: "same-origin", cache: "no-store", keepalive: true })
        .then(function (response) {
          // 401: доступ отозван или истёк — до перезагрузки страницы пинги бессмысленны.
          if (response.status === 401) {
            stop();
          }
        })
        .catch(function () {});
    } catch (error) {
      // Ошибки сети, 429 и 5xx не должны мешать презентации и засорять консоль.
    }
  }

  document.addEventListener("visibilitychange", onVisibilityChange);
  if (document.visibilityState === "visible") {
    onVisibilityChange();
  }
})();
