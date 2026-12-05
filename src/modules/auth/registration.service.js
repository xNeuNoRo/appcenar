import { randomUUID } from 'node:crypto';
import { MongoServerError } from 'mongodb';
import mongoose from 'mongoose';
import { CommerceType } from '../commerce-types/commerce-type.model.js';
import { User } from '../users/user.model.js';
import { USER_ROLE } from '../users/user.constants.js';
import { hashPassword } from './password.js';
import { normalizeImage } from '../../infrastructure/storage/image.js';

export class RegistrationError extends Error {
  /** @param {string} message */
  constructor(message) {
    super(message);
    this.name = 'RegistrationError';
  }
}

export class RegistrationService {
  static async listCommerceTypes() {
    const types = await CommerceType.find().select('name').sort({ name: 1, _id: 1 }).lean().exec();

    return types.map((type) => ({ id: String(type._id), name: type.name }));
  }

  /**
   * @param {import('./registration.types.js').PersonalRegistration} input
   * @param {Buffer} file
   */
  static async registerPersonal(input, file) {
    if (input.role !== USER_ROLE.CLIENT && input.role !== USER_ROLE.DELIVERY) {
      throw new RegistrationError('Selecciona un rol válido.');
    }

    return this.createUser(
      {
        name: input.name,
        lastName: input.lastName,
        phone: input.phone,
        email: input.email,
        username: input.username,
        role: input.role,
      },
      input.password,
      file,
    );
  }

  /**
   * El formulario de comercio no exige username. El identificador interno
   * es único y estable; el comercio inicia sesión mediante su correo.
   *
   * @param {import('./registration.types.js').CommerceRegistration} input
   * @param {Buffer} file
   */
  static async registerCommerce(input, file) {
    if (!/^[a-f0-9]{24}$/i.test(input.commerceType)) {
      throw new RegistrationError('Selecciona un tipo de comercio existente.');
    }

    return this.createUser(
      {
        name: input.name,
        phone: input.phone,
        email: input.email,
        username: 'commerce-' + randomUUID(),
        role: USER_ROLE.COMMERCE,
        commerceType: new mongoose.Types.ObjectId(input.commerceType),
        openingTime: input.openingTime,
        closingTime: input.closingTime,
      },
      input.password,
      file,
    );
  }

  /**
   * La identidad, perfil e imagen se insertan juntos en un documento.
   * Los índices de MongoDB son la autoridad ante registros concurrentes.
   *
   * @private
   * @param {Omit<import('./registration.types.js').PersonalRegistration, 'password'> | (Omit<import('./registration.types.js').CommerceRegistration, 'password' | 'commerceType'> & { username: string, role: 'Commerce', commerceType: mongoose.Types.ObjectId })} profile
   * @param {string} password
   * @param {Buffer} file
   */
  static async createUser(profile, password, file) {
    const image = await normalizeImage(file);
    const passwordHash = await hashPassword(password);

    try {
      const data = {
        ...profile,
        image,
        passwordHash,
        active: false,
        activationPending: true,
      };

      if (profile.role === USER_ROLE.COMMERCE) {
        // La actualización y el borrado del tipo compiten por el mismo documento.
        // Una lectura de existencia por sí sola no evita referencias huérfanas.
        return await mongoose.connection.transaction(async (session) => {
          const result = await CommerceType.updateOne(
            { _id: profile.commerceType },
            { $inc: { registrationRevision: 1 } },
            { session, timestamps: false },
          ).exec();
          if (result.matchedCount !== 1) {
            throw new RegistrationError('Selecciona un tipo de comercio existente.');
          }

          const [user] = await User.create([data], { session });
          return String(user._id);
        });
      }

      const user = await User.create(data);
      return String(user._id);
    } catch (error) {
      if (error instanceof MongoServerError && error.code === 11000) {
        throw new RegistrationError('El nombre de usuario o correo ya está registrado.');
      }

      throw error;
    }
  }
}
