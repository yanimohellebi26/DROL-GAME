package utils;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import java.awt.image.BufferedImage;
import java.lang.reflect.Field;

import org.junit.Test;

import Niveaux.Level;
import main.Game;

public class LoadSaveTest {

	@Test
	public void tousLesNiveauxSontJouables() {
		BufferedImage[] images = LoadSave.GetAllLevels();
		assertEquals(2, images.length);
		for(BufferedImage image : images) {
			Level niveau = new Level(image);
			assertTrue("niveau moins haut que l'écran", niveau.getLevelData().length >= Game.TILES_IN_HEIGHT);
			assertTrue("niveau plus étroit que l'écran", niveau.getLvlOffset() >= 0);
			assertFalse("aucune porte : pas d'ennemi", niveau.getPortes().isEmpty());
			assertTrue("personne à sauver : niveau gagné d'office",
					niveau.getRois().size() + niveau.getFrogs().size() > 0);
		}
	}

	@Test
	public void toutesLesImagesDeclareesExistent() throws IllegalAccessException {
		for(Field f : LoadSave.class.getFields()) {
			String chemin = (String) f.get(null);
			assertNotNull(f.getName() + " introuvable : " + chemin, LoadSave.class.getResource(chemin));
			assertNotNull(f.getName() + " illisible", LoadSave.GetSpriteAtlas(chemin));
		}
	}
}
