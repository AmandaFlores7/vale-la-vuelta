import unittest

from datos.vecinas import vecindad


class Vecindad(unittest.TestCase):
    def test_comparten_un_tramo_no_solo_una_esquina(self):
        a = [(0, 0), (100, 0), (100, 100), (0, 100)]
        b = [(100, 0), (200, 0), (200, 100), (101, 101)]  # tramo común, con un metro de desfase
        c = [(200, 100), (300, 100), (300, 200)]  # solo toca a b en un punto
        self.assertEqual(vecindad(["a", "b", "c"], [a, b, c]), {"a": ["b"], "b": ["a"]})


if __name__ == "__main__":
    unittest.main()
