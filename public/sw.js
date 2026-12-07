self.addEventListener("push", (event) => {
  let payload = {
    title: "Ajoia Brasil",
    body: "Saiu matéria nova.",
    url: "/",
  };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    // O aviso segue com o texto padrão.
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/aviso.png",
      badge: "/aviso.png",
      data: { url: payload.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = (event.notification.data && event.notification.data.url) || "/";
  const target = new URL(path, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin) && "focus" in client) {
          const focused = client.focus();
          if ("navigate" in client) return focused.then(() => client.navigate(target));
          return focused;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    }),
  );
});
