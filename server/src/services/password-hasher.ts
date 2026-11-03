// Password hashing with bcrypt. Cost 12 in production (~0.3 s on a Raspberry Pi 4 per check),
// lower in tests so the suite stays fast.
import bcrypt from 'bcrypt';

export class PasswordHasher {
  private readonly dummyHash: string;

  constructor(private readonly cost = 12) {
    // Used when a login names an unknown user, so the reply takes as long as a real check
    // and response timing does not reveal which usernames exist.
    this.dummyHash = bcrypt.hashSync('dummy-password-for-timing', cost);
  }

  hash(password: string): Promise<string> {
    return bcrypt.hash(password, this.cost);
  }

  verify(password: string, hash: string | undefined): Promise<boolean> {
    return bcrypt.compare(password, hash ?? this.dummyHash).then((ok) => ok && hash !== undefined);
  }
}
