package audios;

import java.io.IOException;
import java.net.URL;
import java.util.Random;

import javax.sound.sampled.AudioInputStream;
import javax.sound.sampled.AudioSystem;
import javax.sound.sampled.BooleanControl;
import javax.sound.sampled.Clip;
import javax.sound.sampled.FloatControl;
import javax.sound.sampled.LineUnavailableException;
import javax.sound.sampled.UnsupportedAudioFileException;

public class AudioManager {

	public static int MENU_1 = 0;
	public static int LEVEL_1 = 1;
	public static int LEVEL_2 = 2;

	public static int DIE = 0;
	public static int JUMP = 1;
	public static int GAMEOVER = 2;
	public static int LVL_COMPLETED = 3;
	public static int ATTACK_ONE = 4;
	public static int ATTACK_TWO = 5;
	public static int ATTACK_THREE = 6;
	public static int TOUCHE = 7;
	public static int SAUVETAGE = 8;

	private static final int AUCUNE = -1;

	private Clip[] sons, effets;
	private int sonCourrant;
	private int musique = AUCUNE;
	private int[] nbEffets;
	private float volume = 1f;
	private boolean sonMute, effetMute;
	private Random rand = new Random();

	public AudioManager() {
		initSons();
		initEffets();
		suivreMusique(MENU_1);
	}

	private void initSons() {
		String[] noms = {"menu", "level1", "level2"};
		sons = new Clip[noms.length];
		for(int i = 0 ; i < sons.length; i++) {
			sons[i] = getClip(noms[i]);
		}
	}

	private void initEffets() {
		String[] noms = {"die", "jump", "gameover", "lvlcompleted", "attack1", "attack2", "attack3", "touche", "sauvetage"};
		effets = new Clip[noms.length];
		nbEffets = new int[noms.length];
		for(int i = 0 ; i < effets.length; i++)
			effets[i] = getClip(noms[i]);

		updateVolumeEffets();

	}

	private Clip getClip(String nom) {
		URL url = getClass().getResource("/audioRes/"+nom+".wav");
		AudioInputStream audio;
		try {
			audio = AudioSystem.getAudioInputStream(url);
			Clip c = AudioSystem.getClip();
			c.open(audio);
			return c;
		} catch (UnsupportedAudioFileException | IOException | LineUnavailableException | IllegalArgumentException e) {
			//IllegalArgumentException : aucune sortie audio sur la machine. Le jeu continue sans son.
			System.err.println("Son indisponible (" + nom + ") : " + e.getMessage());
		}
		return null;
	}

	public void setVolume(float vol) {
		this.volume = vol;
		updateVolumeSons();
		updateVolumeEffets();
	}

	public void stopSon() {
		if(sons[sonCourrant] != null && sons[sonCourrant].isActive())
			sons[sonCourrant].stop();
	}

	public void setSonNiveau(int nivIndex) {
		suivreMusique(nivIndex%2 == 0 ? LEVEL_1 : LEVEL_2);
	}

	public void couperMusique() {
		suivreMusique(AUCUNE);
	}

	//Appelée à chaque mise à jour du jeu : ne fait rien tant que la musique voulue ne change pas
	public void suivreMusique(int son) {
		if(son == musique)
			return;
		musique = son;
		if(son == AUCUNE)
			stopSon();
		else
			playSon(son);
	}

	public void getSonAttack() {
		int dep  = 4;
		dep+= rand.nextInt(3);
		playEffet(dep);
	}

	public void playEffet(int effet) {
		nbEffets[effet]++;
		if(effets[effet] == null)
			return;
		effets[effet].stop();
		effets[effet].setMicrosecondPosition(0);
		effets[effet].start();
	}

	//Nombre de déclenchements, compté même sans carte son : c'est ce que vérifient les tests
	public int getNbEffets(int effet) {
		return nbEffets[effet];
	}

	private void playSon(int son) {
		stopSon();

		sonCourrant = son;
		if(sons[sonCourrant] == null)
			return;
		updateVolumeSons();

		sons[sonCourrant].setMicrosecondPosition(0);
		sons[sonCourrant].loop(Clip.LOOP_CONTINUOUSLY);
	}

	public void sonsMute() {
		this.sonMute = !sonMute;
		for(Clip c :sons) {
			if(c == null)
				continue;
			BooleanControl booleanCtrl = (BooleanControl)c.getControl(BooleanControl.Type.MUTE);
			booleanCtrl.setValue(sonMute);
		}
	}

	public void effetsMute() {
		this.effetMute = !effetMute;
		for(Clip c :effets) {
			if(c == null)
				continue;
			BooleanControl booleanCtrl = (BooleanControl)c.getControl(BooleanControl.Type.MUTE);
			booleanCtrl.setValue(effetMute);
		}
		if(!effetMute)
			playEffet(JUMP);
	}

	private void updateVolumeSons() {
		if(sons[sonCourrant] == null)
			return;
		FloatControl gainCtrl = (FloatControl)sons[sonCourrant].getControl(FloatControl.Type.MASTER_GAIN);
		float range = gainCtrl.getMaximum() - gainCtrl.getMinimum();
		float gain = (range * volume) + gainCtrl.getMinimum();
		gainCtrl.setValue(gain);
	}

	private void updateVolumeEffets() {
		for(Clip c : effets) {
			if(c == null)
				continue;
			FloatControl gainCtrl = (FloatControl)c.getControl(FloatControl.Type.MASTER_GAIN);
			float range = gainCtrl.getMaximum() - gainCtrl.getMinimum();
			float gain = (range * volume) + gainCtrl.getMinimum();
			gainCtrl.setValue(gain);
		}

	}










}
