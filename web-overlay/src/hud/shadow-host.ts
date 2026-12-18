export interface ShadowHostHandle {
  host: HTMLDivElement;
  shadow: ShadowRoot;
  destroy(): void;
}

const HOST_ID = 'idlearc-mage-observer-root';

export function createShadowHost(cssText: string): ShadowHostHandle {
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText =
    'position:fixed;inset:0;z-index:2147483640;pointer-events:none;font-family:system-ui,-apple-system,sans-serif;';

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = cssText;
  shadow.appendChild(style);

  const mount = () => {
    if (!document.body && document.documentElement) {
      document.documentElement.appendChild(host);
    } else if (document.body && !host.isConnected) {
      document.body.appendChild(host);
    }
  };

  if (document.body) {
    mount();
  } else {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  }

  return {
    host,
    shadow,
    destroy() {
      host.remove();
    },
  };
}
