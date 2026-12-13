#!/bin/bash
G="\e[1;32m"; Y="\e[1;33m"; C="\e[1;36m"; R="\e[1;31m"; N="\e[0m"

while true; do
    clear
    echo -e "${C}======================================${N}"
    echo -e "${C}   👑 PANEL DE ADMINISTRADOR VIP 👑${N}"
    echo -e "${C}======================================${N}"
    echo -e "${G}[1]${N} 🔗 Crear y Vincular nuevo Cliente"
    echo -e "${G}[2]${N} 📋 Ver Bots Activos (Clientes)"
    echo -e "${G}[3]${N} ❌ Eliminar un Bot Silenciosamente"
    echo -e "${G}[4]${N} 🔄 Reiniciar todos los Bots"
    echo -e "${G}[5]${N} 🚪 Salir"
    read -p "  ► Opción [1-5]: " op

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
                echo -e "\n  ${Y}👉 Envíale este código a tu cliente. Él debe ir a:${N}"
                echo -e "  ${Y}   Ajustes > Dispositivos vinculados > Vincular con número.${N}"
                echo -e "\n  ${C}Al vincular, el bot le enviará un mensaje de 'Activación Exitosa'.${N}"
            else
                echo -e "  ${R}❌ No se pudo generar el código. Revisa los logs.${N}"
            fi
            read -p "  Presiona Enter para volver..."
            ;;
        2)
            pm2 status
            read -p "  Presiona Enter para volver..."
            ;;
        3)
            read -p "  ► Número del bot a ELIMINAR (ej. 50588888888): " DEL_NUM
            echo -e "  ${Y}Borrando sesión y apagando bot...${N}"
            pm2 delete "bot_$DEL_NUM" > /dev/null 2>&1
            rm -rf /root/moises_bot/sessions/session_client_$DEL_NUM
            echo -e "  ${G}✅ Bot $DEL_NUM eliminado silenciosamente.${N}"
            read -p "  Presiona Enter para volver..."
            ;;
        4)
            pm2 restart all
            echo -e "  ${G}✅ Todos los bots reiniciados.${N}"
            read -p "  Presiona Enter para volver..."
            ;;
        5) exit 0 ;;
    esac
done
