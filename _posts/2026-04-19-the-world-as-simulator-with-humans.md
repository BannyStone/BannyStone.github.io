---
layout: post
title: The World as Simulator with Humans as Agents
subtitle: If a human life is an episode of an agent, what is the training for?
source_name: Substack
source_url: https://leizhou.substack.com/p/the-world-as-simulator-with-humans
canonical_url: https://leizhou.substack.com/p/the-world-as-simulator-with-humans
---

There must be at least one researcher training robots in simulated environments who has had a moment of suspecting that they themselves might also just be an agent inside a simulator.

I try to push this idea further to get a bigger picture for fun:

1. The Engineer is trying to train a kind of Natural Intelligence, so they build a simulator called Universe to simulate the world they inhabit.
2. People are initialized in this simulator, where they interact and evolve (multi-agent + dynamic environment). Each person has a brain that serves as fast weights for online learning, while DNA serves as slow weights for meta-learning.
3. A human life, from birth to death, is an episode. Each person's episode is assigned a budget according to The Engineer's wall clock.
4. Life is, at best, an online learning phase, but definitely not meta-learning. Maybe life is only inference, like a rollout in vLLM/sglang with an environment in the loop. And that's where it gets bleak: there seems to be no free will anymore. Everything is already determined except for sampling randomness. I can only hope I was assigned a higher temperature.
5. We don't know the objective The Engineer uses in the meta-training phase, since we were not trained explicitly toward it within our own episode but only implicitly driven by it through the meta-learned weights.
6. What we experience as objectives in life are just value network outputs in disguise as emotions. We also have a separate world model network that imagines outcomes in both the short and long term. But we still act according to the policy derived from the value network, even when the world model predicts bad outcomes.

I am still optimistic and believe that even though life is like an inference, by interacting with the environment and others, the life trajectory cannot be predicted without unrolling it.
