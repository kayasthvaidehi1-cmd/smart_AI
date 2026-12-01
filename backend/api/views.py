from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from rest_framework.decorators import api_view
from rest_framework.response import Response
from google import genai
from pypdf import PdfReader
from .models import Task, ChatHistory, Prompt 


# Helper function: Gemini AI ne call karva mate
def ask_gemini(prompt_text):
    client = genai.Client(api_key=settings.GEMINI_API_KEY)
    models = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash", "gemini-3.8-flash"]
    
    for m in models:
        
        try:
            response = client.models.generate_content(
                model=m,
                contents=prompt_text,
            )
            return response.text
        except Exception as e:
            print(f"Error with {m}: {e}")
            continue
            
    return "AI server is busy right now. Please try again."
# 1. REGISTER & LOGIN
@api_view(['POST'])
def register_user(request):
    username = request.data.get('username')
    password = request.data.get('password')
    if not username or not password:
        return Response({'error': 'Username and password required'}, status=400)
    if User.objects.filter(username=username).exists():
        return Response({'error': 'Username already exists'}, status=400)
    user = User.objects.create_user(username=username, password=password)
    return Response({'message': 'Registered successfully', 'user_id': user.id, 'username': user.username})

@api_view(['POST'])
def login_user(request):
    username = request.data.get('username')
    password = request.data.get('password')
    user = authenticate(username=username, password=password)
    if user:
        return Response({'user_id': user.id, 'username': user.username})
    return Response({'error': 'Invalid credentials'}, status=400)

# 2. UNIVERSAL AI (Chat, Summarizer, Content Gen, Recommendations)
@api_view(['POST'])
def ai_ask(request):
    user_id = request.data.get('user_id')
    feature = request.data.get('feature_type', 'Chat')
    prompt = request.data.get('prompt', '')

    if feature == 'Summary':
        full_prompt = f"Summarize the following text clearly in bullet points:\n\n{prompt}"
    elif feature == 'Content':
        full_prompt = f"Generate creative, well-structured content/ideas for:\n\n{prompt}"
    elif feature == 'Recommend':
        tasks = list(Task.objects.filter(user_id=user_id, is_completed=False).values_list('title', flat=True))
        full_prompt = f"Based on these pending tasks: {tasks}. Give 3 short, practical productivity recommendations for today."
    else:
        full_prompt = prompt

    try:
        answer = ask_gemini(full_prompt)
        if user_id:
            ChatHistory.objects.create(
                user_id=user_id,
                feature_type=feature,
                user_prompt=prompt or "Daily Recommendations",
                ai_response=answer
            )
        return Response({'response': answer})
    except Exception as e:
        return Response({'error': str(e)}, status=500)

# 3. CHAT HISTORY
@api_view(['GET'])
def get_history(request, user_id):
    chats = ChatHistory.objects.filter(user_id=user_id).order_by('-created_at').values()
    return Response(list(chats))

# 4. SMART TASKS (List, Add, Update, Delete, AI Prioritize)
@api_view(['GET', 'POST'])
def tasks_list(request, user_id):
    if request.method == 'GET':
        tasks = Task.objects.filter(user_id=user_id).order_by('-created_at').values()
        return Response(list(tasks))
    elif request.method == 'POST':
        task = Task.objects.create(
            user_id=user_id,
            title=request.data.get('title'),
            priority=request.data.get('priority', 'Medium')
        )
        return Response({'id': task.id, 'title': task.title, 'priority': task.priority, 'is_completed': task.is_completed})

@api_view(['PUT', 'DELETE'])
def task_detail(request, task_id):
    try:
        task = Task.objects.get(id=task_id)
    except Task.DoesNotExist:
        return Response({'error': 'Task not found'}, status=404)

    if request.method == 'PUT':
        task.is_completed = request.data.get('is_completed', task.is_completed)
        task.priority = request.data.get('priority', task.priority)
        task.save()
        return Response({'message': 'Updated'})
    elif request.method == 'DELETE':
        task.delete()
        return Response({'message': 'Deleted'})

@api_view(['POST'])
def ai_prioritize_tasks(request, user_id):
    tasks = list(Task.objects.filter(user_id=user_id, is_completed=False).values_list('title', flat=True))
    if not tasks:
        return Response({'response': 'No pending tasks to prioritize!'})
    prompt = f"Prioritize these tasks into High, Medium, and Low priority with a 1-line reason for each:\n{tasks}"
    return Response({'response': ask_gemini(prompt)})

# 5. DOCUMENT UPLOAD & Q&A (PDF / TXT)
@api_view(['POST'])
def doc_qa(request):
    file = request.FILES.get('file')
    question = request.data.get('question', 'Summarize this document')
    user_id = request.data.get('user_id')

    if not file:
        return Response({'error': 'Please upload a PDF or TXT file'}, status=400)

    text = ""
    if file.name.endswith('.pdf'):
        reader = PdfReader(file)
        for page in reader.pages:
            text += page.extract_text() or ""
    else:
        text = file.read().decode('utf-8', errors='ignore')

    prompt = f"Document content:\n{text[:15000]}\n\nQuestion: {question}"
    answer = ask_gemini(prompt)

    if user_id:
        ChatHistory.objects.create(
            user_id=user_id, feature_type='DocQA',
            user_prompt=f"[{file.name}] {question}", ai_response=answer
        )
    return Response({'response': answer})

# 6. PROMPT LIBRARY (Auto-adds default prompts if empty)
@api_view(['GET'])
def prompt_library(request):
    if Prompt.objects.count() == 0:
        defaults = [
            ("Fix Grammar", "Writing", "Correct grammar and make this text professional: "),
            ("Write Leave Email", "Email", "Write a polite sick leave email to my manager for 2 days."),
            ("Study Plan", "Productivity", "Create a 7-day study schedule for Python and Django."),
            ("Explain Simply", "Learning", "Explain the following topic in simple words with an example: "),
            ("Project Ideas", "Brainstorming", "Give me 5 unique mini-project ideas using React and AI.")
        ]
        for title, cat, text in defaults:
            Prompt.objects.create(title=title, category=cat, prompt_text=text)
    return Response(list(Prompt.objects.all().values()))

@api_view(['DELETE'])
def delete_history(request, history_id):
    try:
        item = ChatHistory.objects.get(id=history_id)
        item.delete()
        return Response({"message": "Deleted successfully"})
    except ChatHistory.DoesNotExist:
        return Response({"error": "Not found"}, status=404)