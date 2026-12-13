#!/bin/bash
G="\e[1;32m"; Y="\e[1;33m"; C="\e[1;36m"; R="\e[1;31m"; N="\e[0m"

while true; do
    clear
    echo -e "${C}========================================${N}"
    echo -e "${C}   👑 PANEL DE ADMINISTRADOR VIP 👑${N}"
    echo -e "${C}========================================${N}"
    echo -e "${G}[1]${N} 🔗 Crear y Vincular nuevo Cliente"
    echo -e "${G}[2]${N} 📋 Ver Estado de todos los Bots"
    echo -e "${G}[3]${N} 📜 Ver Logs de un Bot (en tiempo real)"
    echo -e "${G}[4]${N} 🔄 Reiniciar un Bot específico"
    echo -e "${G}[5]${N} ❌ Eliminar un Bot (Cortar acceso)"
    echo -e "${G}[6]${N} 🚪 Salir"
    read -p "  ► Opción [1-6]: " op

    case $op in
        1)
            read -p "  ► Nombre del cliente: " NOMBRE
            read -p "  ► Número de WhatsApp (sin +): " NUMERO
            SESSION_NAME="client_$NUMERO"
            
            echo -e "\n  ${Y}[*] Iniciando sesión para $NOMBRE...${N}"
            cd /root/moises_bot
            SESSION_NAME=$SESSION_NAME WA_PAIRING_NUMBER=$NUMERO pm2 start src/index.js --name "bot_$NUMERO" > /dev/null 2>&1
            
            echo -e "  ${Y}[*] Esperando que WhatsApp genere el código...${N}"
            CODE=""
            for i in {1..20}; do
                sleep 2
                LOGS=$(pm2 logs "bot_$NUMERO" --lines 20 --nostream 2>/dev/null | sed 's/\x1b\[[0-9;]*m//g')
                CODE=$(echo "$LOGS" | grep -oE "CÓDIGO.*:.*[A-Z0-9]{8}" | tail -1 | awk -F': ' '{print $2}' | tr -d ' ')
                if [ -n "$CODE" ]; then break; fi
                printf "."
            done

            echo -e "\n"
            if [ -n "$CODE" ]; then
                echo -e "${G}╔════════════════════════════════════════════════════════╗${N}"
                echo -e "${G}║${W}  🔑 CÓDIGO PARA $NOMBRE: ${G}║${N}"
                echo -e "${G}║${C}                 $CODE                 ${G}║${N}"
                echo -e "${G}╚════════════════════════════════════════════════════════╝${N}"
                echo -e "\n  ${Y}👉 Envíale este código a tu cliente.${N}"
            else
                echo -e "  ${R}❌ No se pudo generar el código.${N}"
            fi
            read -p "  Presiona Enter para volver..."
            ;;
        2)
            pm2 status
            read -p "  Presiona Enter para volver..."
            ;;
        3)
            read -p "  ► Número del bot para ver logs (ej. 50588888888): " NUM_LOG
            clear
            echo -e "${Y}Mostrando logs de bot_$NUM_LOG (Ctrl+C para salir)...${N}"
            pm2 logs "bot_$NUM_LOG"
            read -p "  Presiona Enter para volver..."
            ;;
        4)
            read -p "  ► Número del bot a reiniciar: " NUM_RES
            pm2 restart "bot_$NUM_RES"
            echo -e "  ${G}✅ Bot $NUM_RES reiniciado.${N}"
            read -p "  Presiona Enter para volver..."
            ;;
        5)
            read -p "  ► Número del bot a ELIMINAR (ej. 50588888888): " DEL_NUM
            pm2 delete "bot_$DEL_NUM" > /dev/null 2>&1
            rm -rf /root/moises_bot/sessions/session_client_$DEL_NUM
            echo -e "  ${G}✅ Bot $DEL_NUM eliminado silenciosamente.${N}"
            read -p "  Presiona Enter para volver..."
            ;;
        6) exit 0 ;;
    esac
done
