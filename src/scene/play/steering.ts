/** What is wanted of whoever is steered, by keys or anything else. */
export interface Steering {
  /** From -1, brake and then back up, to 1, full speed ahead. */
  ahead: number;
  /** From -1, all the way to the right, to 1, all the way to the left. */
  turn: number;
}
