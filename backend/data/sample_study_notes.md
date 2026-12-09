# Sample Study Notes: Introduction to Neural Networks & RAG

## Neural Networks Fundamentals

A **neural network** is a computational model inspired by the structure and function of biological brains. It consists of interconnected layers of nodes (called **neurons** or **perceptrons**) that transform input data into meaningful predictions.

Each connection between neurons has an associated **weight**, and each neuron has a **bias** term. During a forward pass, a neuron computes a weighted sum of its inputs, adds its bias, and applies a non-linear **activation function** such as ReLU (Rectified Linear Unit) or Sigmoid. Without non-linear activation functions, a multi-layer neural network would collapse into a single linear transformation.

### Backpropagation and Gradient Descent

Training a neural network involves minimizing a **loss function** (such as Cross-Entropy Loss for classification or Mean Squared Error for regression) that measures how far the network's predictions are from the true targets.

**Backpropagation** is the algorithm used to compute the gradient of the loss function with respect to every weight and bias in the network by applying the chain rule of calculus from the output layer backward to the input layer. Once gradients are computed, an optimizer like **Gradient Descent** or **Adam** updates the weights in the opposite direction of the gradient to reduce the loss.

## Embeddings and Vector Search

**Embeddings** are dense numerical vector representations of text, images, or other data in a continuous vector space. Texts with similar semantic meanings are mapped to points that are close together in this space.

To measure how similar two embedding vectors are, systems commonly use **Cosine Similarity**, which measures the cosine of the angle between two vectors:
- A cosine similarity of `1.0` (cosine distance `0.0`) means the vectors point in the exact same direction.
- A cosine similarity of `0.0` (cosine distance `1.0`) means the vectors are orthogonal (unrelated).

## Retrieval-Augmented Generation (RAG)

**Retrieval-Augmented Generation (RAG)** is an architecture that enhances Large Language Models (LLMs) by retrieving relevant context from an external knowledge base before generating an answer.

The standard RAG pipeline has three core stages:
1. **Indexing (Chunking & Embedding):** Documents are split into overlapping chunks (for example, 800 characters with 150 characters of overlap) so that context across boundaries is preserved. Each chunk is converted into an embedding vector and stored in a vector database like ChromaDB.
2. **Retrieval:** When a user asks a question, the query is embedded using the same embedding model, and the top-k most similar chunks are retrieved via vector search.
3. **Grounded Generation:** The retrieved chunks are passed to the LLM along with strict system instructions to answer **only** from the provided context and cite sources accurately. If no chunk passes the similarity threshold, the system refuses to answer rather than hallucinating.
