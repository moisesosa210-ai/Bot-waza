#!/bin/bash
cd "$(dirname "$0")"
R="\e[1;31m"; G="\e[1;32m"; Y="\e[1;33m"; B="\e[1;34m"; M="\e[1;35m"; C="\e[1;36m"; W="\e[1;37m"; N="\e[0m"

IS_TERMUX=0
if [ -d "/data/data/com.termux" ]; then IS_TERMUX=1; ENTORNO="Termux (Android)"; else ENTORNO="VPS (Linux)"; fi
LOGFILE="/tmp/.bot_step.log"

draw_bar() {
    local pct=$1; local width=${2:-12}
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
    local barw=12; local maxlen=$(( cols - barw - 14 ))
    if [ $maxlen -lt 8 ]; then maxlen=8; fi
    local shortmsg="${msg:0:$maxlen}"
    while kill -0 $pid 2>/dev/null; do
        pct=$(( pct + 4 )); if [ $pct -gt 95 ]; then pct=95; fi
        printf "\r${Y}[%s]%3d%% %s${N}\033[K" "$(draw_bar $pct $barw)" "$pct" "$shortmsg"
        sleep 0.2
    done
    wait $pid; local status=$?
    if [ $status -eq 0 ]; then
        printf "\r${G}[%s]100%% ✅ %s${N}\033[K\n" "$(draw_bar 100 $barw)" "$shortmsg"
    else
        printf "\r${R}[%s]%3d%% ⚠️ %s${N}\033[K\n" "$(draw_bar $pct $barw)" "$pct" "$shortmsg"
    fi
    return $status
}

banner() {
    clear
    printf "${C}\n"
    printf "  ███╗   ███╗  ██████╗  ██████╗  ███████╗  █████╗  ${N}\n"
    printf "  ████╗ ████║ ██╔═══██╗██╔═══██╗ ██╔════╝ ██╔══██╗ ${N}\n"
    printf "  ██╔████╔██║ ██║   ██║██║   ██║ ███████╗ ███████║ ${N}\n"
    printf "  ██║╚██╔╝██║ ██║   ██║██║   ██║ ╚════██║ ██╔══██║ ${N}\n"
    printf "  ██║ ╚═╝ ██║ ╚██████╔╝╚██████╔╝ ███████║ ██║  ██║ ${N}\n"
    printf "  ╚═╝     ╚═╝  ╚═════╝  ╚═════╝  ╚══════╝ ╚═╝  ╚═╝ ${N}\n"
    printf "${M}  ═══════════════════════════════════════════════${N}\n"
    printf "${W}        💎 BOT WAZA - GESTOR PREMIUM v3.1 💎${N}\n"
    printf "${M}  ═══════════════════════════════════════════════${N}\n"
    printf "  ${W}ENTORNO: ${G}$ENTORNO${N}\n"
    printf "${M}  ─────────────────────────────────────────────${N}\n"
}

añadir_bot() {
    banner; printf "${B}  [ 🔗 VINCULAR NUEVO NÚMERO (POR CÓDIGO) ]${N}\n\n"
    read -p "  ► NOMBRE para este bot (solo letras/números): " BOT_NAME
    BOT_NAME=$(echo "$BOT_NAME" | tr -cd '[:alnum:]')
    if [ -z "$BOT_NAME" ]; then
        printf "${R}  ⚠️ Nombre inválido.${N}\n"; read -p "  ✅ Enter para volver..."; return
    fi

    read -p "  ► NÚMERO con código de país (ej. 5215512345678): " PHONE_NUMBER
    PHONE_NUMBER=$(echo "$PHONE_NUMBER" | tr -cd '[:digit:]')
    if ! [[ "$PHONE_NUMBER" =~ ^[0-9]{8,15}$ ]]; then
        printf "${R}  ⚠️ Número inválido.${N}\n"; read -p "  ✅ Enter para volver..."; return
    fi

    pm2 delete "bot_${BOT_NAME}" > /dev/null 2>&1
    rm -rf "sessions/session_${BOT_NAME}"
    rm -f .connected
    rm -f "$HOME/.pm2/logs/bot-${BOT_NAME}*-out.log"
    rm -f "$HOME/.pm2/logs/bot-${BOT_NAME}*-error.log"

    printf "\n  ${Y}[*] Iniciando bot '$BOT_NAME'...${N}\n"
    SESSION_NAME=$BOT_NAME PHONE_NUMBER=$PHONE_NUMBER WA_PAIRING_NUMBER=$PHONE_NUMBER \
        pm2 start src/index.js --name "bot_${BOT_NAME}" > /dev/null 2>&1
    pm2 save > /dev/null 2>&1

    printf "  ${Y}[*] Generando código de WhatsApp (espera ~15s)...${N}\n"
    sleep 15

    LOG_FILE=$(ls -t $HOME/.pm2/logs/bot-${BOT_NAME}*-out.log 2>/dev/null | head -n 1)
    CODE=$(grep -aE "[A-Z0-9]{8}" "$LOG_FILE" 2>/dev/null | tail -1 | grep -oE "[A-Z0-9]{8}" | tail -1)

    clear; banner
    if [ -n "$CODE" ]; then
        printf "\n  ${G}╔══════════════════════════════════════════════╗${N}\n"
        printf "  ${G}║${W}  🔑 CÓDIGO DE EMPAREJAMIENTO:                 ${G}║${N}\n"
        printf "  ${G}║${C}              $CODE              ${G}║${N}\n"
        printf "  ${G}╚══════════════════════════════════════════════╝${N}\n\n"
        printf "  ${Y}👉 WhatsApp > Dispositivos vinculados > Vincular con número${N}\n\n"
        printf "  ${W}⏳ ESPERANDO VINCULACIÓN (90 segundos):${N}\n\n"

        VINCULADO=0
        for i in {90..1}; do
            if [ -f ".connected" ]; then VINCULADO=1; break; fi
            printf "\r     ⏳ Esperando... $i segundos...   "
            sleep 1
        done
        printf "\r                                                      \r"

        if [ "$VINCULADO" -eq 1 ]; then
            printf "\n  ${G}╔══════════════════════════════════════════════╗${N}\n"
            printf "  ${G}║        ✅ ¡VINCULACIÓN EXITOSA!                  ${G}║${N}\n"
            printf "  ${G}╚══════════════════════════════════════════════╝${N}\n\n"
            read -p "  ✅ Enter para volver al menú..."
        else
            printf "\n  ${R}⚠️ No se detectó vinculación en 90 segundos.${N}\n"
            read -p "  ✅ Enter para volver al menú..."
        fi
    else
        printf "\n  ${R}⚠️ No se generó código. Revisa logs con opción [2].${N}\n"
        printf "  ${Y}  Posibles causas: número mal escrito, WhatsApp bloqueó.${N}\n\n"
        read -p "  ✅ Enter para volver al menú..."
    fi
}

ver_logs() {
    banner; printf "${B}  [ 📋 VER LOGS ]${N}\n\n"
    BOTS=$(pm2 list 2>/dev/null | grep "bot_" | awk '{print $4}')
    if [ -z "$BOTS" ]; then printf "  ${Y}No hay bots activos.${N}\n"; read -p "  ✅ Enter para volver..."; return; fi
    echo "  Cuentas disponibles:"
    PS3="  ► Selecciona la cuenta: "
    select BOT_NAME in $BOTS; do
        if [ -n "$BOT_NAME" ]; then
            printf "\n  ${Y}Últimas 40 líneas...${N}\n\n"
            sleep 1; pm2 logs "$BOT_NAME" --lines 40 --nostream
            break
        fi
    done
    read -p "  ✅ Enter para volver..."
}

limpiar_todo_pm2() {
    banner; printf "${R}  [ 🗑️ RESET TOTAL DE PM2 ]${N}\n\n"
    read -p "  ¿Seguro? (s/n): " confirm
    if [[ "$confirm" =~ ^[sS] ]]; then
        pm2 delete all > /dev/null 2>&1; pm2 kill > /dev/null 2>&1
        rm -rf ~/.pm2; rm -rf sessions/session_*
        pm2 update > /dev/null 2>&1
        printf "\n  ${G}✅ Limpieza total exitosa.${N}\n"
    else printf "\n  ${Y}Cancelado.${N}\n"; fi
    read -p "  ✅ Enter para volver..."
}

actualizar_bot() {
    banner; printf "${B}  [ ⬆️ ACTUALIZAR BOT ]${N}\n\n"
    cd "$HOME"
    rm -rf "$HOME/bot_backup_temp"; mkdir -p "$HOME/bot_backup_temp"
    [ -d "$HOME/moises_bot/sessions" ] && cp -r "$HOME/moises_bot/sessions" "$HOME/bot_backup_temp/"
    [ -f "$HOME/moises_bot/.env" ] && cp "$HOME/moises_bot/.env" "$HOME/bot_backup_temp/"
    pm2 delete all > /dev/null 2>&1
    rm -rf "$HOME/moises_bot"
    run_step "Descargando versión limpia" "git clone https://github.com/moisesosa210-ai/Bot-waza.git $HOME/moises_bot"
    cd "$HOME/moises_bot"
    [ -d "$HOME/bot_backup_temp/sessions" ] && cp -r "$HOME/bot_backup_temp/sessions" .
    [ -f "$HOME/bot_backup_temp/.env" ] && cp "$HOME/bot_backup_temp/.env" .
    rm -rf "$HOME/bot_backup_temp"
    run_step "Instalando dependencias" "npm install --no-audit --no-fund"
    chmod +x cliente.sh
    pm2 update > /dev/null 2>&1
    for session_dir in sessions/session_*; do
        if [ -d "$session_dir" ]; then
            BOT_NAME=$(basename "$session_dir" | sed 's/session_//')
            printf "  ${Y}[*] Reiniciando bot '$BOT_NAME'...${N}\n"
            SESSION_NAME=$BOT_NAME pm2 start src/index.js --name "bot_$BOT_NAME" > /dev/null 2>&1
        fi
    done
    pm2 save > /dev/null 2>&1
    printf "\n  ${G}✅ ¡Actualizado!${N}\n"; read -p "  ✅ Enter para salir..."; exit 0
}

desinstalar_todo() {
    banner; printf "${R}  [ 🗑️ DESINSTALAR TODO ]${N}\n\n"
    read -p "  Escribe 'CONFIRMAR': " confirm
    if [[ "$confirm" == "CONFIRMAR" ]]; then
        cd "$HOME"
        pm2 delete all > /dev/null 2>&1; pm2 save --force > /dev/null 2>&1
        if [ $IS_TERMUX -eq 1 ]; then rm -f /data/data/com.termux/files/usr/bin/bot; else sudo rm -f /usr/local/bin/bot; fi
        rm -rf "$HOME/moises_bot"
        printf "\n  ${G}✅ Sistema desinstalado.${N}\n"; exit 0
    else printf "\n  ${Y}Cancelado.${N}\n"; read -p "  ✅ Enter para volver..."; fi
}

while true; do
    banner
    printf "${M}  ─────────────────────────────────────────────${N}\n"
    printf "  ${C}[1]${N} 🔗 Vincular nuevo WhatsApp\n"
    printf "  ${C}[2]${N} 📋 Ver Logs de una cuenta\n"
    printf "  ${C}[3]${N} ❌ LIMPIAR TODO PM2\n"
    printf "  ${C}[4]${N} ⬆️ Actualizar Bot\n"
    if [ $IS_TERMUX -eq 1 ]; then
        printf "  ${C}[5]${N} 🔄 Restaurar Conexión\n"
        printf "  ${C}[6]${N} 🗑️ Desinstalar Todo\n"
        printf "  ${C}[7]${N} 🚪 Salir\n"
        printf "${M}  ─────────────────────────────────────────────${N}\n"
        read -p "  ► Opción [1-7]: " op
        case $op in
            1) añadir_bot;; 2) ver_logs;; 3) limpiar_todo_pm2;; 4) actualizar_bot;;
            5) pm2 resurrect; printf "  ${G}✅ Restaurado.${N}\n"; read -p "  Enter...";;
            6) desinstalar_todo;; 7) exit 0;;
        esac
    else
        printf "  ${C}[5]${N} 🗑️ Desinstalar Todo\n"
        printf "  ${C}[6]${N} 🚪 Salir\n"
        printf "${M}  ─────────────────────────────────────────────${N}\n"
        read -p "  ► Opción [1-6]: " op
        case $op in
            1) añadir_bot;; 2) ver_logs;; 3) limpiar_todo_pm2;; 4) actualizar_bot;;
            5) desinstalar_todo;; 6) exit 0;;
        esac
    fi
done
