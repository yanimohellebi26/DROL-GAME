package entities;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.awt.Color;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;

import org.junit.Test;

import Niveaux.Level;
import main.Game;
import utils.Constantes.EnemyConstantes;

public class EnemyManagerTest {

	/** Niveau vide avec une seule porte (vert = 1) dans la colonne donnée. */
	private static Level niveauAvecPorte(int colonne) {
		BufferedImage img = new BufferedImage(40, Game.TILES_IN_HEIGHT, BufferedImage.TYPE_INT_RGB);
		for(int y = 0; y < img.getHeight(); y++)
			for(int x = 0; x < img.getWidth(); x++)
				img.setRGB(x, y, new Color(11, x == colonne && y == 5 ? 1 : 255, 255).getRGB());
		return new Level(img);
	}

	private static Rectangle2D.Float colonne(int c) {
		return new Rectangle2D.Float((c - 1) * Game.TILES_SIZE, 0, 3 * Game.TILES_SIZE, Game.GAME_HEIGHT);
	}

	@Test
	public void changerDeNiveauArreteLesPortesPrecedentes() throws InterruptedException {
		EnemyManager manager = new EnemyManager(null);
		manager.loadEnemies(niveauAvecPorte(5));
		manager.loadEnemies(niveauAvecPorte(30));
		Thread.sleep(3000); // premier ennemi 2 s après le chargement

		assertFalse("la porte de l'ancien niveau génère encore", manager.enemyHit(colonne(5)));
		assertTrue("la porte du niveau courant ne génère rien", manager.enemyHit(colonne(30)));
	}

	@Test
	public void unCoupTueUnCrabeEtResetLeRanime() {
		Crabby crabe = new Crabby(100, 100);
		crabe.hurt(10);
		assertEquals(EnemyConstantes.DEAD, crabe.getEtat());

		crabe.resetEnemy();
		assertEquals(EnemyConstantes.IDLE, crabe.getEtat());
		assertTrue(crabe.isActive());
	}
}
