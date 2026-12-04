---
layout: default
wide: true
title: Research
permalink: /research/
---

<h1>Research</h1>

{% capture me %}<span class="me">{{ site.author }}</span>{% endcapture %}
{% assign current = site.data.publications | where_exp: "p", "p.earlier != true" %}
{% assign earlier = site.data.publications | where: "earlier", true %}

<section class="research">
  <h2 class="label">Selected publications and preprints</h2>
  {% include pub-list.html pubs=current me=me %}
</section>

{% if earlier.size > 0 %}
<section class="research">
  <h2 class="label">Earlier publications</h2>
  {% include pub-list.html pubs=earlier me=me %}
</section>
{% endif %}
