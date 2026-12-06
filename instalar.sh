#!/bin/bash
clear; export TERM=xterm-256color; cd ~
G="\e[1;32m"; C="\e[1;36m"; Y="\e[1;33m"; R="\e[1;31m"; N="\e[0m"
printf "${C}\n==================================================\n       🚀 INSTALADOR AUTOMÁTICO - BOT VIP      \n==================================================\n${N}\n"

if [ "$EUID" -ne 0 ]; then SUDO="sudo"; else SUDO=""; fi
LOGFILE="$HOME/.instalar_bot.log"

draw_bar() {
    local pct=$1; local width=${2:-10}
    local filled=$(( pct * width / 100 )); local empty=$(( width - filled ))
    local bar=""; for ((i=0;i<filled;i++)); do bar+="█"; done
    for ((i=0;i<empty;i++)); do bar+="░"; done
    printf "%s" "$bar"
}

run_step() {
    local msg="$1"; shift
    bash -c "$*" > "$LOGFILE" 2>&1 &
    local pid=$!; local pct=0
    local cols=$(tput cols 2>/dev/null || echo 40)
    local barw=10; local maxlen=$(( cols - barw - 12 ))
    if [ $maxlen -lt 8 ]; then maxlen=8; fi
    local shortmsg="${msg:0:$maxlen}"
    while kill -0 $pid 2>/dev/null; do
        pct=$(( pct + 2 )); if [ $pct -gt 95 ]; then pct=95; fi
        printf "\r${Y}[%s]%3d%% %s${N}\033[K" "$(draw_bar $pct $barw)" "$pct" "$shortmsg"
        sleep 0.2
    done
    wait $pid; local status=$?
    if [ $status -eq 0 ]; then
        printf "\r${G}[%s]100%% ✅ %s${N}\033[K\n" "$(draw_bar 100 $barw)" "$shortmsg"
    else
        printf "\r${R}[%s]%3d%% ⚠️ %s${N}\033[K\n" "$(draw_bar $pct $barw)" "$pct" "$shortmsg"
        printf "  ${R}(ver %s)${N}\n" "$LOGFILE"
    fi
    return $status
}

if [ -d "/data/data/com.termux" ]; then
    BIN_DIR="/data/data/com.termux/files/usr/bin"
    printf "${G}✅ Entorno Termux detectado (Android)${N}\n\n"
    run_step "Actualizando paquetes de Termux" "pkg update -y"
    run_step "Instalando Node.js, git y herramientas" "pkg install nodejs-lts git curl python make clang ffmpeg -y"
else
    BIN_DIR="/usr/local/bin"
    printf "${G}✅ Entorno VPS detectado (Linux)${N}\n\n"
    run_step "Actualizando paquetes del sistema" "$SUDO apt update -y"
    run_step "Instalando git, curl y ffmpeg" "$SUDO apt install git curl ffmpeg -y"
    run_step "Configurando repositorio de Node.js" "curl -fsSL https://deb.nodesource.com/setup_20.x | $SUDO bash -"
    run_step "Instalando Node.js" "$SUDO apt-get install -y nodejs"
fi

printf "  ${Y}[*] Instalando PM2 (Gestor de procesos)...${N}\n"
$SUDO npm install -g pm2 --no-audit --no-fund > "$HOME/.pm2_install.log" 2>&1
if which pm2 > /dev/null 2>&1; then
    printf "  ${G}✅ PM2 instalado correctamente.${N}\n"
else
    printf "  ${R}❌ Error instalando PM2. Revisa $HOME/.pm2_install.log${N}\n"
fi

run_step "Descargando proyecto desde GitHub" "rm -rf ~/moises_bot; git clone https://github.com/moisesosa210-ai/Bot-waza.git ~/moises_bot"

cd ~/moises_bot || { printf "${R}❌ No se pudo entrar a ~/moises_bot.${N}\n"; exit 1; }
mkdir -p sessions
run_step "Instalando módulos internos del bot" "npm install"
chmod +x cliente.sh

printf "  ${Y}[*] Configurando comando 'bot'...${N}\n"
rm -f $BIN_DIR/bot
printf '#!/bin/bash\ncd ~/moises_bot\n./cliente.sh\n' > $BIN_DIR/bot 2>/dev/null || $SUDO bash -c "printf '#!/bin/bash\ncd ~/moises_bot\n./cliente.sh\n' > $BIN_DIR/bot"
chmod +x $BIN_DIR/bot 2>/dev/null || $SUDO chmod +x $BIN_DIR/bot

printf "\n${G}==================================================\n"
printf "✅ ¡INSTALACIÓN COMPLETADA CON ÉXITO!\n"
printf "Para abrir el menú, escribe: ${C}bot${G}\n"
printf "==================================================${N}\n"
