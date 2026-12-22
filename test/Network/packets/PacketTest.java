package Network.packets;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import Network.packets.Packet.PacketTypes;

/** Chaque paquet doit être relu à l'identique et porter le bon identifiant. */
public class PacketTest {

	private static PacketTypes typeDe(Packet p) {
		return Packet.chercherPacket(new String(p.getData()).substring(0, 2));
	}

	@Test
	public void loginEstReconnuCommeLogin() {
		// Régression : l'en-tête valait "02", le serveur traitait la connexion comme un déplacement.
		Packet00Login p = new Packet00Login("Ada", 200f, 175.5f);
		assertEquals(PacketTypes.LOGIN, typeDe(p));

		Packet00Login lu = new Packet00Login(p.getData());
		assertEquals("Ada", lu.getUserName());
		assertEquals(200f, lu.getX(), 0f);
		assertEquals(175.5f, lu.getY(), 0f);
	}

	@Test
	public void deplacementAllerRetour() {
		Packet02Move p = new Packet02Move("Ada", 12.25f, 300f);
		assertEquals(PacketTypes.MOVE, typeDe(p));

		Packet02Move lu = new Packet02Move(p.getData());
		assertEquals("Ada", lu.getUserName());
		assertEquals(12.25f, lu.getX(), 0f);
		assertEquals(300f, lu.getY(), 0f);
	}

	@Test
	public void attaqueDirectionEtScoreAllerRetour() {
		Packet03Attack attaque = new Packet03Attack("Ada", true);
		assertEquals(PacketTypes.ATTACK, typeDe(attaque));
		assertTrue(new Packet03Attack(attaque.getData()).getAttack());

		Packet04Direction direction = new Packet04Direction("Ada", true, false, true);
		assertEquals(PacketTypes.DIRECTION, typeDe(direction));
		Packet04Direction lue = new Packet04Direction(direction.getData());
		assertTrue(lue.isLeft());
		assertFalse(lue.isRight());
		assertTrue(lue.isJump());

		Packet05Score score = new Packet05Score("Ada", 25);
		assertEquals(PacketTypes.SCORE, typeDe(score));
		assertEquals(25, new Packet05Score(score.getData()).getScore());
	}

	@Test
	public void lectureIgnoreLesOctetsNulsDuTampon() {
		// Le serveur et le client lisent dans un tampon de 1024 octets.
		byte[] tampon = new byte[1024];
		byte[] data = new Packet05Score("Ada", 40).getData();
		System.arraycopy(data, 0, tampon, 0, data.length);
		assertEquals(40, new Packet05Score(tampon).getScore());
	}

	@Test
	public void identifiantInconnuOuIllisible() {
		assertEquals(PacketTypes.INVLIDE, Packet.chercherPacket("99"));
		assertEquals(PacketTypes.INVLIDE, Packet.chercherPacket("Ga"));
	}
}
