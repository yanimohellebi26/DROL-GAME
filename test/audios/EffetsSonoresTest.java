package audios;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assume.assumeFalse;

import java.awt.GraphicsEnvironment;
import java.awt.event.InputEvent;
import java.awt.event.KeyEvent;
import java.awt.event.MouseEvent;

import javax.sound.sampled.AudioFormat;
import javax.sound.sampled.AudioInputStream;
import javax.sound.sampled.AudioSystem;
import javax.swing.JPanel;

import org.junit.Test;

import entities.Joueur;
import gamestates.Gamestate;
import gamestates.Playing;
import main.Game;
import modesjeu.Mode;

/** Vérifie que chaque événement déclenche son effet, sans carte son : AudioManager compte les demandes. */
public class EffetsSonoresTest {

	private static final String[] FICHIERS = {"menu", "level1", "level2", "die", "jump", "gameover",
			"lvlcompleted", "attack1", "attack2", "attack3", "touche", "sauvetage"};

	@Test
	public void tousLesSonsSontDesWavLisiblesEtNonMuets() throws Exception {
		for(String nom : FICHIERS) {
			java.net.URL url = AudioManager.class.getResource("/audioRes/" + nom + ".wav");
			assertNotNull(nom + " absent", url);
			try(AudioInputStream in = AudioSystem.getAudioInputStream(url)) {
				assertEquals(nom, AudioFormat.Encoding.PCM_SIGNED, in.getFormat().getEncoding());
				byte[] octets = in.readAllBytes();
				int crete = 0;
				for(int i = 0; i + 1 < octets.length; i += 2)
					crete = Math.max(crete, Math.abs((octets[i + 1] << 8) | (octets[i] & 0xff)));
				assertTrue(nom + " presque muet : " + crete, crete > 2000);
			}
		}
	}

	private static int attaques(AudioManager son) {
		return son.getNbEffets(AudioManager.ATTACK_ONE) + son.getNbEffets(AudioManager.ATTACK_TWO)
				+ son.getNbEffets(AudioManager.ATTACK_THREE);
	}

	@Test(timeout = 60000)
	public void chaqueEvenementDeLaPartieAUnSon() throws InterruptedException {
		assumeFalse("pas d'écran", GraphicsEnvironment.isHeadless());

		Game game = new Game();
		AudioManager son = game.getAudioManager();
		Playing playing = game.getPlaying();
		Gamestate.state = Gamestate.PLAYING;
		Thread.sleep(700); // le joueur tombe sur le premier étage
		Joueur joueur = playing.getJoueur();
		Mode mode = playing.getModejeu();
		JPanel source = new JPanel();

		playing.keyPressed(new KeyEvent(source, KeyEvent.KEY_PRESSED, 0, 0, KeyEvent.VK_SPACE, ' '));
		Thread.sleep(100);
		playing.keyReleased(new KeyEvent(source, KeyEvent.KEY_RELEASED, 0, 0, KeyEvent.VK_SPACE, ' '));
		assertEquals("saut", 1, son.getNbEffets(AudioManager.JUMP));

		playing.mouseClicked(new MouseEvent(source, MouseEvent.MOUSE_CLICKED, 0, InputEvent.BUTTON1_DOWN_MASK,
				10, 10, 1, false, MouseEvent.BUTTON1));
		assertEquals("attaque", 1, attaques(son));

		joueur.changeHealth(-15);
		assertEquals("coup reçu", 1, son.getNbEffets(AudioManager.TOUCHE));

		joueur.checkRescue(playing.getLevelManager().getCurrentLevel().getRois().get(0).getHitbox());
		assertEquals("sauvetage", 1, son.getNbEffets(AudioManager.SAUVETAGE));
		assertTrue(mode.musiqueActive());

		playing.setLevelCompleted(true);
		playing.setLevelCompleted(true);
		assertEquals("fin de niveau, une seule fois", 1, son.getNbEffets(AudioManager.LVL_COMPLETED));
		assertFalse(mode.musiqueActive());
		playing.resetAll();
		assertTrue(mode.musiqueActive());

		joueur.changeHealth(-100);
		Thread.sleep(2500); // animation de mort : 8 images de 25 mises à jour, soit 1 s
		assertEquals("mort", 1, son.getNbEffets(AudioManager.DIE));
		assertEquals("défaite", 1, son.getNbEffets(AudioManager.GAMEOVER));
		assertEquals("le coup mortel ne joue pas le son de blessure", 1, son.getNbEffets(AudioManager.TOUCHE));
		assertFalse(mode.musiqueActive());

		playing.resetAll();
		Gamestate.state = Gamestate.MENU;
	}
}
