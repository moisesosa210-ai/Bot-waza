#!/bin/bash
cd "$(dirname "$0")"
R="\e[1;31m"; G="\e[1;32m"; Y="\e[1;33m"; B="\e[1;34m"; M="\e[1;35m"; C="\e[1;36m"; W="\e[1;37m"; N="\e[0m"

IS_TERMUX=0
if [ -d "/data/data/com.termux" ]; then IS_TERMUX=1; ENTORNO="Termux (Android)"; else ENTORNO="VPS (Linux)"; fi

LOGFILE="/tmp/.bot_step.log"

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
        pct=$(( pct + 4 )); if [ $pct -gt 95 ]; then pct=95; fi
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

banner() {
    clear
    COLS=$(tput cols 2>/dev/null || echo 80)
    if [ "$COLS" -ge 90 ]; then
        printf "${C}\n"
        printf "  ███╗   ███╗ ██████╗ ██╗███████╗███████╗███████╗    ██████╗  ██████╗ ████████╗\n"
        printf "  ████╗ ████║██╔═══██╗██║██╔════╝██╔════╝██╔════╝    ██╔══██╗██╔═══██╗╚══██╔══╝\n"
        printf "  ██╔████╔██║██║   ██║██║███████╗█████╗  ███████╗    ██████╔╝██║   ██║   ██║   \n"
        printf "  ██║╚██╔╝██║██║   ██║██║╚════██║██╔══╝  ╚════██║    ██╔══██╗██║   ██║   ██║   \n"
        printf "  ██║ ╚═╝ ██║╚██████╔╝██║███████║███████╗███████║    ██████╔╝╚██████╔╝   ██║   \n"
        printf "  ╚═╝     ╚═╝ ╚═════╝ ╚═╝╚══════╝╚══════╝╚══════╝    ╚═════╝  ╚═════╝    ╚═╝   \n"
        printf "${M}  ══════════════════════════════════════════════════════════════════════════${N}\n"
        printf "${W}                   💎 GESTOR MULTI-BOT PREMIUM 💎${N}\n"
        printf "${M}  ══════════════════════════════════════════════════════════════════════════${N}\n"
    else
        printf "${C}\n"
        printf "${W}  💎 GESTOR MULTI-BOT PREMIUM 💎${N}\n"
        printf "${M}  ──────────────────────────${N}\n"
    fi
    printf "  ${W}ENTORNO: ${G}$ENTORNO${N}\n"
    printf "${M}  ──────────────────────────${N}\n"
}

añadir_bot() {
    banner; printf "${B}  [ 🔗 VINCULAR NUEVO NÚMERO (POR CÓDIGO) ]${N}\n\n"
    read -p "  ► NOMBRE para este bot (solo letras/números): " BOT_NAME
    
    # FIX: Limpiar el nombre a la fuerza (quitar espacios, dejar solo letras y números)
    BOT_NAME=$(echo "$BOT_NAME" | tr -cd '[:alnum:]')
    
    if [ -z "$BOT_NAME" ]; then
        printf "${R}  ⚠️ Nombre inválido. Usa solo letras y números.${N}\n"
        read -p "  ✅ Enter para volver..."; return
    fi
    
    read -p "  ► NÚMERO (sin +, ej. 5215512345678): " PHONE_NUMBER
    # LIMPIEZA PROFUNDA PRE-VINCULACION
    pm2 delete all > /dev/null 2>&1
    rm -rf sessions/session_${BOT_NAME}*
    rm -rf .connected

    # Borrar procesos previos con ese nombre
    pm2 delete "bot_${BOT_NAME}" > /dev/null 2>&1
    pm2 save > /dev/null 2>&1

    SESSION_PATH="sessions/session_$BOT_NAME"
    if [ -d "$SESSION_PATH" ]; then
        rm -rf "$SESSION_PATH"
    fi

    rm -f "$HOME/.pm2/logs/bot-${BOT_NAME}*-out.log"
    rm -f "$HOME/.pm2/logs/bot-${BOT_NAME}*-error.log"
    pm2 update > /dev/null 2>&1

    printf "\n  ${Y}[*] Iniciando bot '$BOT_NAME'...${N}\n"
    SESSION_NAME=$BOT_NAME PHONE_NUMBER=$PHONE_NUMBER WA_PAIRING_NUMBER=$PHONE_NUMBER pm2 start src/index.js --name "bot_$BOT_NAME" > /dev/null 2>&1
    pm2 save >/dev/null 2>&1

    printf "  ${Y}[*] Generando código de WhatsApp (espera 10s)...${N}\n"
    sleep 10

    LOG_FILE=$(ls -t $HOME/.pm2/logs/bot-${BOT_NAME}*-out.log 2>/dev/null | head -n 1)
    CODE=$(grep -a "CÓDIGO" "$LOG_FILE" 2>/dev/null | tail -1 | awk -F': ' '{print $2}' | tr -d ' ')

    clear
    banner
    if [ -n "$CODE" ]; then
        printf "\n  ${G}╔════════════════════════════════════════════════════════╗${N}\n"
        printf "  ${G}║${W}  🔑 TU CÓDIGO DE EMPAREJAMIENTO ES:                    ${G}║${N}\n"
        printf "  ${G}║${C}                 $CODE                 ${G}║${N}\n"
        printf "  ${G}╚════════════════════════════════════════════════════════╝${N}\n\n"
        printf "  ${Y}👉 Abre WhatsApp > Dispositivos vinculados > Vincular con número.${N}\n\n"
        printf "  ${W}⏳ ESPERANDO VINCULACIÓN (Tienes 60 segundos):${N}\n\n"

        VINCULADO=0
        for i in {60..1}; do
            if [ -f ".connected" ]; then
                VINCULADO=1
                break
            fi
            printf "\r     ⏳ Esperando... $i segundos restantes...   "
            sleep 1
        done
        printf "\r                                                      \r"

        if [ "$VINCULADO" -eq 1 ]; then
            printf "\n  ${G}╔════════════════════════════════════════════════════════╗${N}\n"
            printf "  ${G}║              ✅ ¡VINCULACIÓN EXITOSA!                  ║${N}\n"
            printf "  ${G}╚════════════════════════════════════════════════════════╝${N}\n\n"
            read -p "  ✅ Presiona Enter para volver al menú principal..."
        else
            printf "\n  ${R}⚠️ No se detectó la vinculación en 60 segundos.${N}\n\n"
            while true; do
                read -p "  [1] Reintentar / [0] Salir al menú: " opcion
                if [ "$opcion" == "1" ]; then
                    pm2 delete "bot_${BOT_NAME}" > /dev/null 2>&1
                    rm -rf "$SESSION_PATH"
                    añadir_bot
                    return
                elif [ "$opcion" == "0" ]; then
                    return
                fi
            done
        fi
    else
        printf "\n  ${R}⚠️ Error: WhatsApp bloqueó la solicitud. Espera 30 minutos.\n\n"
        read -p "  ✅ Presiona Enter para volver al menú..."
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
            printf "\n  ${Y}Mostrando últimas 30 líneas...${N}\n\n"
            sleep 1; pm2 logs "$BOT_NAME" --lines 30 --nostream
            break
        fi
    done
    read -p "  ✅ Enter para volver..."
}

limpiar_todo_pm2() {
    banner; printf "${R}  [ 🗑️ RESET TOTAL DE PM2 (Borrar Zombies) ]${N}\n\n"
    printf "  ${Y}Esto borrará TODOS los procesos y limpiará la memoria de PM2.${N}\n"
    read -p "  ¿Seguro que quieres limpiar todo? (s/n): " confirm
    
    if [[ "$confirm" == "s" || "$confirm" == "S" ]]; then
        printf "\n  ${Y}[*] Matando todos los procesos...${N}\n"
        pm2 delete all > /dev/null 2>&1
        pm2 kill > /dev/null 2>&1
        
        printf "  ${Y}[*] Borrando memoria de PM2 (dump.pm2)...${N}\n"
        rm -rf ~/.pm2
        
        printf "  ${Y}[*] Borrando todas las sesiones viejas...${N}\n"
        rm -rf sessions/session_*
        
        printf "  ${Y}[*] Reiniciando PM2 desde cero...${N}\n"
        pm2 update > /dev/null 2>&1
        
        printf "\n  ${G}✅ ¡Limpieza total exitosa! PM2 está en blanco.${N}\n"
    else
        printf "\n  ${Y}Cancelado.${N}\n"
    fi
    read -p "  ✅ Enter para volver..."
}

actualizar_bot() {
    banner; printf "${B}  [ ⬆️ ACTUALIZAR BOT (LIMPIEZA PROFUNDA) ]${N}\n\n"
    printf "  ${Y}[*] Iniciando actualización segura...${N}\n"
    
    cd "$HOME"
    
    rm -rf "$HOME/bot_backup_temp"
    mkdir -p "$HOME/bot_backup_temp"
    if [ -d "$HOME/moises_bot/sessions" ]; then cp -r "$HOME/moises_bot/sessions" "$HOME/bot_backup_temp/"; fi
    if [ -f "$HOME/moises_bot/.env" ]; then cp "$HOME/moises_bot/.env" "$HOME/bot_backup_temp/"; fi

    pm2 delete all > /dev/null 2>&1
    rm -rf "$HOME/moises_bot"

    run_step "Descargando versión limpia" "git clone https://github.com/moisesosa210-ai/Bot-waza.git $HOME/moises_bot"
    cd "$HOME/moises_bot"

    if [ -d "$HOME/bot_backup_temp/sessions" ]; then cp -r "$HOME/bot_backup_temp/sessions" .; fi
    if [ -f "$HOME/bot_backup_temp/.env" ]; then cp "$HOME/bot_backup_temp/.env" .; fi
    rm -rf "$HOME/bot_backup_temp"

    run_step "Instalando dependencias nuevas" "npm install --no-audit --no-fund"
    chmod +x cliente.sh
    
    pm2 update > /dev/null 2>&1

    for session_dir in sessions/session_*; do
        if [ -d "$session_dir" ]; then
            BOT_NAME=$(basename "$session_dir" | sed 's/session_//')
            if [[ ! "$BOT_NAME" =~ -[0-9]+$ ]]; then
                printf "  ${Y}[*] Reiniciando bot '$BOT_NAME'...${N}\n"
                SESSION_NAME=$BOT_NAME pm2 start src/index.js --name "bot_$BOT_NAME" > /dev/null 2>&1
            fi
        fi
    done
    pm2 save > /dev/null 2>&1

    printf "\n  ${G}✅ ¡Actualizado con limpieza profunda!${N}\n"
    printf "  ${Y}El menú se cerrará. Por favor, escribe 'bot' de nuevo.${N}\n"
    read -p "  ✅ Enter para salir..."
    exit 0 
}

desinstalar_todo() {
    banner; printf "${R}  [ 🗑️ DESINSTALAR TODO ]${N}\n\n"
    read -p "  ¿Seguro? Escribe 'CONFIRMAR': " confirm
    if [[ "$confirm" == "CONFIRMAR" ]]; then
        cd "$HOME"
        pm2 delete all > /dev/null 2>&1; pm2 save --force > /dev/null 2>&1
        if [ -d "/data/data/com.termux" ]; then rm -f /data/data/com.termux/files/usr/bin/bot; else sudo rm -f /usr/local/bin/bot; fi
        rm -rf "$HOME/moises_bot"
        printf "\n  ${G}✅ Sistema desinstalado por completo.${N}\n"; exit 0
    else printf "\n  ${Y}Cancelado.${N}\n"; read -p "  ✅ Enter para volver..."; fi
}

restaurar_conexion() {
    banner; printf "${B}  [ 🔄 RESTAURAR CONEXIÓN ]${N}\n\n"
    printf "  ${Y}Úsalo si cerraste Termux o reiniciaste.${N}\n"
    read -p "  ¿Restaurar ahora? (s/n): " confirm
    if [[ "$confirm" == "s" || "$confirm" == "S" ]]; then
        pm2 update > /dev/null 2>&1
        pm2 resurrect > /dev/null 2>&1; printf "\n  ${G}✅ Procesos restaurados.${N}\n"; pm2 list | grep "bot_"
    fi
    read -p "  ✅ Enter para volver..."
}

while true; do
    banner
    printf "${M}  ──────────────────────────────────────────${N}\n"
    printf "  ${C}[1]${N} 🔗 Vincular nuevo WhatsApp\n"
    printf "  ${C}[2]${N} 📋 Ver Logs de una cuenta\n"
    printf "  ${C}[3]${N} ❌ LIMPIAR TODO PM2 (Zombies)\n"
    printf "  ${C}[4]${N} ⬆️ Actualizar Bot (Limpieza Profunda)\n"
    if [ $IS_TERMUX -eq 1 ]; then printf "  ${C}[5]${N} 🔄 Restaurar Conexión\n"; fi
    printf "  ${C}[6]${N} 🗑️ Desinstalar Todo\n"
    if [ $IS_TERMUX -eq 1 ]; then printf "  ${C}[7]${N} 🚪 Salir\n"; else printf "  ${C}[5]${N} 🚪 Salir\n"; fi
    printf "${M}  ──────────────────────────────────────────${N}\n"

    if [ $IS_TERMUX -eq 1 ]; then
        read -p "  ► Opción [1-7]: " op
        case $op in 1) añadir_bot;; 2) ver_logs;; 3) limpiar_todo_pm2;; 4) actualizar_bot;; 5) restaurar_conexion;; 6) desinstalar_todo;; 7) exit 0;; esac
    else
        read -p "  ► Opción [1-6]: " op
        case $op in 1) añadir_bot;; 2) ver_logs;; 3) limpiar_todo_pm2;; 4) actualizar_bot;; 5) exit 0;; 6) desinstalar_todo;; esac
    fi
done
