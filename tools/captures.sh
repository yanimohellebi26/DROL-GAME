#!/usr/bin/env bash
# Lance le JAR dans un écran virtuel, joue au clavier et à la souris, capture le résultat.
# Appelé par l'étape « partie » du Dockerfile ; sortie dans ./captures.
set -euo pipefail
mkdir -p captures
export DISPLAY=:99

Xvfb :99 -screen 0 1920x1080x24 >/dev/null 2>&1 &
sleep 1
openbox >/dev/null 2>&1 &
sleep 1
java -jar drol-game.jar >jeu.log 2>&1 &
jeu=$!
sleep 4

fenetre=$(xdotool search --onlyvisible --class main-MainClass | tail -1)
eval "$(xdotool getwindowgeometry --shell "$fenetre")"
echo "fenêtre ${WIDTH}x${HEIGHT} en ${X},${Y}"
# Décalage mesuré de la zone de jeu (1740x986) sous la barre de titre d'openbox
ox=$((X + 1)); oy=$((Y + 40)); taille=1740x986

photo() { ffmpeg -loglevel error -y -f x11grab -video_size "$taille" -i ":99+$ox,$oy" -frames:v 1 -vf scale=1160:-1 "captures/$1.png"; }
clic()  { xdotool mousemove $((ox + $1)) $((oy + $2)); sleep 0.3; xdotool mousedown 1; sleep 0.1; xdotool mouseup 1; }

photo menu

clic 870 356            # bouton « Play »
sleep 1
xdotool type --delay 80 "Joueur"
xdotool key Return
sleep 1.5

ffmpeg -loglevel error -y -f x11grab -framerate 12 -video_size "$taille" -i ":99+$ox,$oy" -t 9 \
  -c:v libx264 -preset ultrafast -qp 0 partie.mkv &
video=$!
sleep 0.5
xdotool keydown Right   # traverse l'étage, tombe dans le trou
for _ in 1 2 3 4; do sleep 1.1; xdotool click 1; done
sleep 0.4
xdotool keyup Right
xdotool keydown Left    # revient vers le roi à sauver
for _ in 1 2 3 4; do sleep 0.4; xdotool click 1; done
photo solo
sleep 0.6
xdotool keyup Left
wait "$video"

xdotool key Escape
sleep 0.5
photo pause

ffmpeg -loglevel error -y -i partie.mkv \
  -vf "scale=720:-1:flags=neighbor,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none" captures/partie.gif

kill -0 "$jeu"          # le jeu doit encore tourner
if grep -q "^Exception\|^	at " jeu.log; then cat jeu.log; exit 1; fi
kill "$jeu"
