package utils;

import static main.Game.TILES_SIZE;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.awt.geom.Rectangle2D;
import java.util.Arrays;

import org.junit.Before;
import org.junit.Test;

import main.Game;

/** Collisions sur une carte vide (tuile 11), avec un sol en ligne 5 et un mur en colonne 8. */
public class HelpMethodsTest {

	private static final int VIDE = 11;
	private static final int PLEIN = 0;
	private int[][] carte;

	@Before
	public void creerCarte() {
		carte = new int[Game.TILES_IN_HEIGHT][Game.TILES_IN_WIDTH];
		for(int[] ligne : carte)
			Arrays.fill(ligne, VIDE);
		Arrays.fill(carte[5], PLEIN);
		for(int y = 0; y < 5; y++)
			carte[y][8] = PLEIN;
	}

	private static Rectangle2D.Float hitbox(float x, float y) {
		return new Rectangle2D.Float(x, y, 40, 50);
	}

	@Test
	public void deplacementLibreDansLeVide() {
		assertTrue(HelpMethods.CanMoveHere(2 * TILES_SIZE, 2 * TILES_SIZE, 40, 50, carte));
	}

	@Test
	public void deplacementBloqueParSolMurEtBords() {
		assertFalse(HelpMethods.CanMoveHere(2 * TILES_SIZE, 5 * TILES_SIZE - 10, 40, 50, carte));
		assertFalse(HelpMethods.CanMoveHere(8 * TILES_SIZE - 10, 2 * TILES_SIZE, 40, 50, carte));
		assertFalse(HelpMethods.CanMoveHere(-1, 2 * TILES_SIZE, 40, 50, carte));
		assertFalse(HelpMethods.CanMoveHere(Game.TILES_IN_WIDTH * TILES_SIZE - 10, 2 * TILES_SIZE, 40, 50, carte));
	}

	@Test
	public void chuteSeTermineSurLeSol() {
		Rectangle2D.Float h = hitbox(2 * TILES_SIZE, 4 * TILES_SIZE + 5);
		h.y = HelpMethods.GetEntityYPosUnderRoofOrAboveFloor(h, 1f);
		assertEquals(5 * TILES_SIZE - 50 - 1, h.y, 0f);
		assertTrue(HelpMethods.IsEntityOnFloor(h, carte));
		h.y -= TILES_SIZE;
		assertFalse(HelpMethods.IsEntityOnFloor(h, carte));
	}

	@Test
	public void joueurColleAuMurDeDroite() {
		Rectangle2D.Float h = hitbox(7 * TILES_SIZE + 5, 2 * TILES_SIZE);
		assertEquals(8 * TILES_SIZE - 40 - 1, HelpMethods.GetEntityPosNextToWall(h, 2f), 0f);
	}

	@Test
	public void ligneDeVueCoupeeParUnMur() {
		Rectangle2D.Float ennemi = hitbox(2 * TILES_SIZE, 4 * TILES_SIZE);
		assertTrue(HelpMethods.IsSightClear(carte, ennemi, hitbox(6 * TILES_SIZE, 4 * TILES_SIZE), 4));
		assertFalse(HelpMethods.IsSightClear(carte, ennemi, hitbox(12 * TILES_SIZE, 4 * TILES_SIZE), 4));
	}
}
