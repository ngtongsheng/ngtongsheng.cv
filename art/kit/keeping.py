"""Keeps what the scene scripts return between two Blender runs. Blender's own vectors and matrices cannot be pickled."""

import copyreg
import pickle

from mathutils import Matrix, Vector


def _vector(numbers):
    return Vector(numbers)


def _matrix(rows):
    return Matrix(rows)


copyreg.pickle(Vector, lambda vector: (_vector, (tuple(vector),)))
copyreg.pickle(Matrix, lambda matrix: (_matrix, (tuple(map(tuple, matrix)),)))


def keep(path, state):
    with open(path, "wb") as out:
        pickle.dump(state, out)


def kept(path):
    with open(path, "rb") as source:
        return pickle.load(source)
