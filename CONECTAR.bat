@echo off
chcp 65001 >nul
title Conectar WhatsApp - Controle Financeiro
cd /d "%~dp0"
if not exist node_modules (
  echo Instalando dependencias pela primeira vez...
  call npm install
)
node src/conectar.js
pause
