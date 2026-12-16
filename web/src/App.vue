<script setup lang="ts">
import Studio from './Studio.vue'
import Admin from './Admin.vue'
const admin = /^\/admin\/?$/.test(location.pathname)
</script>
<template>
  <a href="#main" class="skip">跳到主要内容</a>
  <header class="top"><div class="frame bar"><a href="/" class="brand"><svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" fill="#963e28"/><g fill="none" stroke="#fff6e9" stroke-width="2" stroke-linejoin="round"><path d="m9 15 11-5 11 5v12l-11 5-11-5zM9 15l11 5 11-5M20 20v12M15 12l11 5"/></g></svg>退件手记</a><a v-if="admin" class="nav" href="/">← 返回制作台</a></div></header>
  <main id="main" class="frame"><Admin v-if="admin"/><Studio v-else/></main>
  <footer class="frame"><span>退件手记</span><span>仅用于退货地址整理</span></footer>
</template>
