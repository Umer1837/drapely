/** A clothing category for one gender, e.g. Jeans (women). */
export class Category {
  static GENDERS = Object.freeze(['men', 'women', 'unisex']);

  #id;
  #name;
  #gender;

  constructor({ id, name, gender }) {
    this.#id = id;
    this.#name = name;
    this.#gender = gender;
  }

  get id() { return this.#id; }
  get name() { return this.#name; }
  get gender() { return this.#gender; }

  toJSON() {
    return { id: this.#id, name: this.#name, gender: this.#gender };
  }
}
