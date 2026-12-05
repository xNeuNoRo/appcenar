import { IMAGE_CONTENT_TYPE } from '../../infrastructure/storage/image.js';
import { getCurrentUser } from '../auth/auth.middleware.js';
import { User } from './user.model.js';

export class UserImageController {
  /**
   * Solo permite consultar la foto de la propia cuenta autenticada.
   *
   * @param {import('express').Request} _req
   * @param {import('express').Response} res
   */
  static async own(_req, res) {
    const user = getCurrentUser(res);
    if (!user) throw new Error('Identidad requerida.');

    const document = await User.findOne({ _id: user.id, active: true }).select('+image').exec();
    if (!document?.image) {
      res.sendStatus(404);
      return;
    }

    res.set('Cache-Control', 'private, no-store').type(IMAGE_CONTENT_TYPE).send(document.image);
  }
}
