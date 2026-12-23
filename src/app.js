// -----------------------------------------------------------------------------
// Registers every SDK handler on a GladysIntegration (or the SDK's fake Gladys)
// and returns the service, so index.js stays a few lines and the tests drive
// the very same wiring.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './config.js';
import { ActionFailure, INIT_FAILED, REPORTS, render } from './messages.js';
import { SCENE_ACTIONS } from './scenes.js';
import { StationService, WIDGET_KEY } from './service.js';
import { WIDGETS } from './widgets.js';

const logger = createLogger({ name: 'toulouse-meteo-app' });

/**
 * @param {object} gladys GladysIntegration instance
 * @param {object} [options] test seams: fetch, now, timers
 */
export function registerHandlers(gladys, options = {}) {
  const service = new StationService({
    gladys,
    fetch: options.fetch,
    now: options.now,
    timers: options.timers ?? true,
  });

  // Resolved once the service has started; every handler waits for it, so a
  // request arriving during the start is not lost.
  let resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });
  let started = false;
  const whenReady =
    (fn) =>
    async (...args) => {
      await ready;
      return fn(...args);
    };

  gladys.on('connected', async () => {
    try {
      const config = normalizeConfig(await gladys.getConfig());
      if (started) {
        // A reconnection (Gladys restarted): publish everything again.
        await service.resync(config);
        return;
      }
      started = true;
      await service.start(config);
    } catch (err) {
      logger.error('Initialization failed', err);
      await gladys.setConnectionStatus(false, INIT_FAILED).catch(() => {});
    } finally {
      resolveReady();
    }
  });

  // Devices are published with should_poll: false (read on the service's own
  // timer); this only serves a Gladys that would poll anyway.
  gladys.onPoll(whenReady(() => service.refresh()));

  gladys.onScanRequest(whenReady(() => service.refresh({ discover: true })));

  gladys.onDeviceCreated(whenReady((device) => service.onDeviceCreated(device)));

  // The widget shows the names given in Gladys: a rename or a removal
  // refreshes it (the SDK keeps gladys.devices up to date).
  const refreshWidget = async () => {
    await gladys.requestWidgetRefresh?.(WIDGET_KEY)?.catch?.(() => {});
  };
  gladys.onDeviceUpdated?.(refreshWidget);
  gladys.onDeviceDeleted?.(
    whenReady(async (device) => {
      service.onDeviceDeleted(device);
      await refreshWidget();
    }),
  );

  gladys.onConfigUpdated(whenReady((newConfig) => service.reconfigure(normalizeConfig(newConfig))));

  const actions = {
    status: async () => {
      await service.firstReading();
      // Nothing read and the portal down: a failure, in red.
      if (service.catalogAt === null && service.catalogError) {
        throw new ActionFailure(render(REPORTS, 'error', { error: service.catalogError }));
      }
      return service.status();
    },
  };
  for (const [key, handler] of Object.entries(actions)) {
    gladys.onAction(key, whenReady(handler));
  }

  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(
      key,
      whenReady((fields) => handler(service, { fields })),
    );
  }

  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(
      key,
      whenReady((request) => widget.get(service, request)),
    );
  }

  return {
    service,
    ready,
    actions: Object.keys(actions),
    stop: () => service.stop(),
  };
}
