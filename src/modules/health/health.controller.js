export class HealthController {
  /**
   * @param {import('express').Request} _req
   * @param {import('express').Response} res
   * @returns {void}
   */
  static live(_req, res) {
    res.set('Cache-Control', 'no-store').json({ status: 'ok' });
  }

  /**
   * @param {() => Promise<boolean>} isReady
   * @returns {import('express').RequestHandler}
   */
  static ready(isReady) {
    return async (_req, res) => {
      const ready = await isReady();
      res
        .set('Cache-Control', 'no-store')
        .status(ready ? 200 : 503)
        .json({ status: ready ? 'ready' : 'unavailable' });
    };
  }
}
