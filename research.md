---
layout: default
wide: true
title: Research
permalink: /research/
---

<h1>Research</h1>

<section class="research">
  <h2 class="label">Publications</h2>
  <ol class="pub-list">
  {% capture me %}<span class="me">{{ site.author }}</span>{% endcapture %}
  {% for pub in site.data.publications %}
    <li class="pub">
      <p class="pub-venue label">
        {% if pub.short %}<span class="pub-short">{{ pub.short }}</span>{% endif %}
        {{ pub.venue }} {{ pub.year }}
      </p>
      <h3 class="pub-title">
        {% assign first = pub.links | first %}
        {% if first %}<a href="{{ first.url }}">{{ pub.title }}</a>{% else %}{{ pub.title }}{% endif %}
      </h3>
      <p class="pub-authors">{{ pub.authors | replace: site.author, me }}</p>
      {% if pub.tldr %}<p class="pub-tldr">{{ pub.tldr }}</p>{% endif %}
      {% if pub.links.size > 0 %}
      <p class="pub-links">
        {% for l in pub.links %}<a class="label" href="{{ l.url }}">{{ l.label }}</a>{% endfor %}
      </p>
      {% endif %}
    </li>
  {% endfor %}
  </ol>
</section>
