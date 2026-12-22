package modesjeu;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.junit.Assume.assumeFalse;

import java.awt.Graphics;
import java.awt.GraphicsEnvironment;
import java.awt.image.BufferedImage;
import java.util.ArrayList;

import org.junit.Test;

import Niveaux.Level;
import entities.Equipage;
import gamestates.Gamestate;
import gamestates.Playing;
import main.Game;

/** Lance le vrai jeu (fenêtre et boucle comprises) et enchaîne tous les niveaux. Ignoré sans écran. */
public class PartieSoloTest {

	private static void dessiner(Game game) {
		BufferedImage ecran = new BufferedImage(Game.GAME_WIDTH, Game.GAME_HEIGHT, BufferedImage.TYPE_INT_RGB);
		Graphics g = ecran.getGraphics();
		game.render(g); // lève une exception si le niveau est plus petit que l'écran
		g.dispose();
	}

	@Test(timeout = 60000)
	public void sauverToutLEquipageTermineChaqueNiveau() throws InterruptedException {
		assumeFalse("pas d'écran", GraphicsEnvironment.isHeadless());

		Game game = new Game();
		Playing playing = game.getPlaying();
		dessiner(game);
		Gamestate.state = Gamestate.PLAYING;

		int nbNiveaux = playing.getLevelManager().getAmountOfLevels();
		for(int i = 0; i < nbNiveaux; i++) {
			assertEquals(i, playing.getLevelManager().getLevelIndex());
			Thread.sleep(500); // la boucle de jeu tourne : gravité, déplacements
			dessiner(game);
			assertFalse("niveau gagné sans rien faire", playing.getModejeu().levelCompleted);

			Level niveau = playing.getLevelManager().getCurrentLevel();
			ArrayList<Equipage> equipage = new ArrayList<Equipage>(niveau.getRois());
			equipage.addAll(niveau.getFrogs());
			for(Equipage membre : equipage)
				assertTrue(playing.checkMemberRescue(membre.getHitbox()));

			Thread.sleep(500);
			assertTrue("niveau non terminé", playing.getModejeu().levelCompleted);
			dessiner(game);
			playing.loadNextLevel();
		}

		assertEquals("retour au menu après le dernier niveau", Gamestate.MENU, Gamestate.state);
		assertEquals(0, playing.getLevelManager().getLevelIndex());
	}
}
